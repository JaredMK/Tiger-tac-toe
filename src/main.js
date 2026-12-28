// The page's entry. Install the listeners in their original order, then start the page.
import { setGameText } from './core/gametext.js';
import { init as bowlingInit } from './games/bowling/view.js';
import { setBullsConfig } from './games/bullseye/rules.js';
import { init as bullseyeInit } from './games/bullseye/view.js';
import { init as echoInit } from './games/echo/view.js';
import { setFlashConfig } from './games/flash/rules.js';
import { setHeadConfig } from './games/headcount/rules.js';
import { setOddConfig } from './games/oddone/rules.js';
import { setPinConfig } from './games/pinball/rules.js';
import { setBowlConfig } from './games/bowling/rules.js';
import { setPigConfig } from './games/pig/rules.js';
import { setRoadsConfig } from './games/roads/rules.js';
import { setPlinkoConfig } from './games/plinko/rules.js';
import { init as pongInit } from './games/pong/view.js';
import { setScoopConfig } from './games/scoop/rules.js';
import { setHopConfig } from './games/skyhop/rules.js';
import { setSnapConfig } from './games/snapshot/rules.js';
import { loadTrivia } from './games/trivia/view.js';
import { triviaReady } from './games/trivia/rules.js';
import { setWheelsConfig } from './games/wheels/rules.js';
import { initViews, loadGameStyles } from './ui/views.js';
import { SND, init as soundInit } from './audio/sound.js';
import { init as musicInit } from './audio/music.js';
import { connectQuiet, finishLogin, gateStart, hadAccount, redirectPending } from './net/accounts.js';
import { connected, init as connectInit } from './net/connect.js';
import { checkResume, freshVisit, openFind, resumable } from './net/matchmaking.js';
import { fetchReleases } from './net/releases.js';
import { warmSocial } from './net/social.js';
import { closeSeat, init as roomInit, joinCode, joinName, joinRoom, linkJoin, resumeOnline, setJoinCode, setJoinName } from './net/room.js';
import { chunkFailed, devAct, devAudio, devError, devOpen, devPulse, init as trackingInit, quitOnBoot, takeTag } from './net/tracking.js';
import { devShort, ownerLink } from './net/owner.js';
import { app, clockTimer, commit, save, setClockTimer, setMenuNote, state } from './ui/app.js';
import { loadSettings } from './net/settings.js';
import { refreshNewsHistory, setNews } from './ui/news.js';
import { clipsFetch } from './ui/clipdata.js';
import { lineupOpen, patchLineupArt, setLineupCfg } from './ui/lineup.js';
import { setTuneVersions, setTunes } from './core/tune.js';
import { AI_CLOCK } from './core/ai.js';
import { setAiWeights } from './core/aiw.js';
import { setAnimFast, setAnimFx, setAnimSpeed } from './core/timer.js';
import { paceInit } from './ui/pace.js';
import { init as settingsInit } from './ui/settings.js';
import { setClientMins, setOnlineMins, updateNeeded } from './ui/update.js';
import { initPlatform, onAppLink, startLink, tidyLink } from './net/platform.js';
import { liveBoot, liveReady, liveSeen, setLive } from './net/liveupdate.js';
import { init as chaosInit } from './ui/chaos.js';
import { tick } from './ui/clock.js';
import { KEY } from './ui/config.js';
import { init as debugInit } from './ui/debug.js';
import { init as duoInit } from './ui/duo.js';
import { init as fingerInit } from './ui/finger.js';
import { init as inputInit, guardNew, guardOnline, joinAsk, linkCode, matchUnderway, setJoinAsk } from './ui/input.js';
import { init as physicsInit, loadPhysics } from './ui/physics.js';
import { drawn, render } from './ui/render.js';
import { setRunConfig } from './games/shared/runner.js';
import { init as runnerInit } from './ui/runner.js';
import { sandboxBoot, sandboxParams } from './ui/sandbox.js';
import { acctLoading, setAcctLoading } from './ui/screens/menu.js';
import { playFlash } from './ui/turns.js';
import { previewUnlock } from './ui/unlocked.js';

debugInit();
// CSS alone hides the wobble. Stop the SVG filter's own SMIL clock as well.
const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
const filter = document.getElementById('tboil')?.ownerSVGElement;
if (motion && filter?.pauseAnimations) {
  const sync = () => motion.matches ? filter.pauseAnimations() : filter.unpauseAnimations();
  sync();
  motion.addEventListener?.('change', sync);
}
// Import only the views a board, replay or visible preview needs. The game-only CSS loads alongside them.
let triviaLoad;
function prepareData(type) {
  if ((!type || type === 'trivia') && !triviaLoad) {
    triviaLoad = Promise.resolve(loadTrivia()).finally(() => { if (!triviaReady()) triviaLoad = null; });
  }
  if (type === 'trivia') return triviaLoad;
  if (!type || ['pool', 'golf', 'bowling', 'pinball', 'castle'].includes(type)) return loadPhysics();
}
initViews(async t => {
  prepareData(t);
  const [view] = await Promise.all([import(`./games/${t}/view.js`), loadGameStyles()]);
  return view;
}, (t, e) => {
  const msg = String(e && e.message || e);
  if (!chunkFailed(msg)) devError('views', t + ': ' + msg);
}, types => { if (state.screen === 'menu' && lineupOpen && types && patchLineupArt(app, types)) return; if (state.screen === 'menu' || state.screen === 'news-history') render(); }, prepareData);
bullseyeInit();
echoInit();
fingerInit();
bowlingInit();
physicsInit();
runnerInit();
trackingInit();
settingsInit();
duoInit();                                                  // two panels where the window has the room (ui/duo.js), before the first draw
connectInit();                                              // (back in front: the socket bounced before the room's resync below)
roomInit();
inputInit();
pongInit();
SND.report = devAudio;                                      // (the sound's ups and downs, to the device's and match's logs)
soundInit();
musicInit();
chaosInit();
AI_CLOCK.now = () => performance.now();                      // the engine's computer keeps to its time budget here (the Hard computer, where the core runs it itself: Super Chaos)
// The admin's settings (config/*: Mini-game Settings, the tuning cards, the Hard computer's weights), for the
// squares dealt from then on: read at the start, and again whenever the page comes back into view (at most
// once a minute), so a change on the dashboard reaches a phone that stayed open.
let configsAt = 0;
function loadConfigs() {
  configsAt = Date.now();
  loadSettings([
    ['clients', v => { const was = updateNeeded(); setClientMins(v); if (updateNeeded() !== was) render(); }, true],
    ['online', setOnlineMins, true], ['live', setLive, true],
    ['tune', setTunes, true], ['versions', setTuneVersions, true], ['ai', setAiWeights, true],
    ['anim', v => { setAnimSpeed(v && v.speed); setAnimFast(v && v.fast); setAnimFx(v && v.fx); }, true],
    ['lineup', setLineupCfg, true], ['news', setNews, true], ['text', setGameText, true],
    ['run', setRunConfig], ['bulls', setBullsConfig], ['wheels', setWheelsConfig],
    ['plinko', setPlinkoConfig], ['pig', setPigConfig], ['roads', setRoadsConfig],
    ['oddone', setOddConfig, false, 'odd'], ['headcount', setHeadConfig], ['flash', setFlashConfig],
    ['snapshot', setSnapConfig], ['skyhop', setHopConfig], ['scoop', setScoopConfig],
    ['pinball', setPinConfig], ['bowling', setBowlConfig],
  ]);
  clipsFetch();                                               // the app: the live site's newer walkthroughs saved on the phone (ui/clipdata.js)
  refreshNewsHistory();                                       // when the app returns to the foreground with What's new open
}
document.addEventListener('visibilitychange', () => {
  liveSeen(document.visibilityState === 'visible');            // the app: a newer game looked for, or taken once put away (net/liveupdate.js)
  if (document.visibilityState !== 'visible' || sandboxParams()) return;
  if (!connected) fetchReleases();   // guests may be using REST without a live database listener
  if (Date.now() - configsAt > 60000) loadConfigs();
});
window.addEventListener('online', () => { if (!connected && !sandboxParams()) fetchReleases(); });
function boot() {
  paceInit();                                                 // the player's Animation setting, from this device (ui/pace.js; the account's follows a login)
  initPlatform();                                             // the app: links out of the game open in its own browser (net/platform.js)
  setClockTimer(setInterval(tick, 250));
  if (sandboxParams()) { prepareData(); sandboxBoot(); return; }   // the admin's test play: one mini-game with the editor's settings (no live config, nothing saved or reported)
  gateStart();                                                // staging: who this is, for the allowlist's gate (src/net/accounts.js)
  fetchReleases();                                            // which mini-games are released, before any match is set up
  loadConfigs();                                              // the admin's settings, for the squares to come
  takeTag();                                                  // a playtester's link (?t=sam): before the address is tidied below
  ownerLink(ok => { if (ok) { setMenuNote('This device is marked as yours'); render(); } });   // the owner link (?owner=<token>: net/owner.js): before the address is tidied below
  devShort();                                                 // (this device's short ID, for Settings: worked out once)
  devOpen();
  setInterval(devPulse, 60000);
  try { setJoinName(localStorage.getItem(KEY + '.name') || ''); } catch (e) { /* no storage */ }
  const url = startLink(), link = linkCode(url);
  if (link) devAct('invite-open');                             // (the growth events: a join link opened)
  const autoJoin = link ? roomLink(link) : null;
  if (link) tidyLink();                                       // handled once: a reload is not a second link
  try { const nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0]; if (quitOnBoot(nav && nav.type)) save(); } catch (e) { /* (never worth a failed start) */ }   // a local match left behind by a close or reload: ended as 'closed' with its quit facts (net/tracking.js)
  if (state.screen !== 'join' && !joinAsk) freshVisit();      // a fresh visit: the main menu (a join link: joining, or its question over the match it would leave)
  const play = !link && playLink(url);                        // the empty-queue alert's link: straight into Find Match
  const withFriend = !link && playWord(url) === 'friend';     // an ad's link (/?play=friend&t=friends, December 2026): Play a friend, a first visit's too, whose menu has Play against the computer alone
  if (play || withFriend) tidyLink();
  if (!link && previewUnlock(url)) tidyLink();                // staging alone: /?unlock=fedora shows the "New outfit unlocked!" card (ui/unlocked.js)
  if (withFriend && state.screen === 'menu') { state.screen = 'human'; connectQuiet().then(ok => { if (ok) warmSocial(); }); }   // (Back is the main menu as ever; a match held stays held)
  if (state.flash && !state.spot) playFlash(true);           // a result still on show at the reload: its move has played, the result finishes
  commit();                                                   // (a match that ended as the page loaded is reported like any other)
  if (resumable) checkResume();                               // (a match held for Resume that has ended meanwhile: its button goes)
  if (state.online) resumeOnline();
  else if (hadAccount() || redirectPending()) {             // logged in before, or back from Google's sign-in page: the account, in the background
    setAcctLoading(true); render();
    connectQuiet().then(() => { setAcctLoading(false); finishLogin(); commit(); if (play && !joinAsk) guardOnline(openFind); });
  }
  else if (play) guardOnline(openFind);                          // (a saved local match: the question first, ui/input.js guardNew)
  if (autoJoin) guardOnline(() => linkJoin(autoJoin));        // (someone with no account is asked first: log in, create an account, or play as a guest; net/room.js linkJoin)
  onAppLink(openLink);                                        // the app: a link opened while it runs (a Universal Link to tictacchaos.com/join/CODE or /?room=CODE)
}
const playWord = url => { try { return new URL(url, 'https://tictacchaos.com/').searchParams.get('play'); } catch (e) { return null; } };   // a link's ?play=: 'find' or 'friend'
const playLink = url => playWord(url) === 'find';
// A join link's code: the room joined at once by someone logged in, someone with no account asked first (net/room.js linkJoin), or, with
// a match under way, the question whether to leave it first. Returns the code to join now, or null.
function roomLink(link) {
  if (state.online && state.online.code === link) return null;            // the same room: carry on in it
  if (matchUnderway()) { setJoinAsk({ code: link }); return null; }        // ask first: the match would be left
  if (state.online) { const o = state.online; connectQuiet().then(ok => { if (ok && o.code && o.me) closeSeat(o.code, o.me, o.role === 'host'); }); state.online = null; }   // a lobby (left cleanly once connected)
  setJoinCode(link); state.screen = 'join'; state.setup.mode = 'two';
  return link;
}
// A link handed to the app while it runs (the page itself is never reloaded for it): a room's code joins (or asks first),
// the alert's Find Match link opens Find Match.
function openLink(url) {
  const link = linkCode(url);
  if (link) { const code = roomLink(link); commit(); if (code) guardOnline(() => linkJoin(code)); return; }
  if (playLink(url) && !matchUnderway()) guardOnline(openFind);
}

SND.load();                                                // menu sounds only, and only with sound on

// The app: a newer game already on the phone is taken before this one starts; once this one is up and drawn, it is kept.
liveBoot().catch(() => false).then(going => {
  if (going) return;
  boot();
  let looks = 0;
  const look = () => { if (drawn()) liveReady(); else if (++looks < 40) setTimeout(look, 500); };   // (never drawn: the plugin takes this game back)
  setTimeout(look, 0);
});
