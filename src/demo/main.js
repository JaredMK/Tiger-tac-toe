// The offline demo's entry (scripts/build-demo.js bundles it, with the registry cut to its nine games, into one page): the
// game's own modules, the same screens, but a fixed board of nine mini-games, the computer as the only opponent, and no
// network of any kind (no Firebase, no accounts, no analytics: the demo's page names no project, so every net/ module finds
// itself unconfigured and does nothing; its content security policy lets nothing out either). It opens straight into a match
// against the computer on Easy (no menu, no setup); the menu is reached from in the match. A trimmed copy of src/main.js:
// only what these nine games and the computer need is started. window.TTC_DEMO is set by the page before this runs.
import { normCpu, setFixedBoard } from '../core/match.js';
import { setTuneVersions, setTunes } from '../core/tune.js';
import { AI_CLOCK } from '../core/ai.js';
import { setAiWeights } from '../core/aiw.js';
import { setAnimFast, setAnimFx, setAnimSpeed } from '../core/timer.js';
import { GAMES, VIEWS } from '../games/index.js';
import { SND, init as soundInit } from '../audio/sound.js';
import { freshVisit } from '../net/matchmaking.js';
import { setReleases } from '../net/releases.js';
import { abandonHeld, holdingLocal, init as trackingInit } from '../net/tracking.js';
import { initPlatform } from '../net/platform.js';
import { commit, setClockTimer, state } from '../ui/app.js';
import { obState } from '../ui/onboard.js';
import { paceInit } from '../ui/pace.js';
import { init as settingsInit } from '../ui/settings.js';
import { tick } from '../ui/clock.js';
import { init as inputInit, playComputer } from '../ui/input.js';
import { render } from '../ui/render.js';
import { DEMO_BOARD } from './board.js';
import SETTINGS from 'demo:settings';                      // (build-demo.js: the settings baked in: the games' own settings, the computer's weights, the pace)

// Each game's view, loaded as the menu comes up (as src/main.js does, one chunk each there; one file here).
const VIEW = {
  ttt: () => import('../games/ttt/view.js'), coins: () => import('../games/coins/view.js'), candy: () => import('../games/candy/view.js'),
  hilo: () => import('../games/hilo/view.js'), c4: () => import('../games/c4/view.js'), claw: () => import('../games/claw/view.js'),
  split: () => import('../games/split/view.js'), bump: () => import('../games/bump/view.js'), hangman: () => import('../games/hangman/view.js'),
};
VIEWS.wait = Promise.all(Object.keys(GAMES).map(t => (VIEW[t] ? VIEW[t]() : Promise.reject(new Error('the demo has no view for ' + t))).then(v => { GAMES[t].view = v; })))
  .then(() => { VIEWS.done = true; render(); })
  .catch(e => { console.error('[demo] a game view did not load:', e && e.message); VIEWS.done = true; render(); });

// The settings this build was made with (production's, as of the build: scripts/build-demo.js): applied once, here, for every
// square dealt; nothing is ever read from a database.
setTunes(SETTINGS.tune || null);
setTuneVersions(SETTINGS.versions || null);
setAiWeights(SETTINGS.ai || null);
setAnimSpeed(SETTINGS.anim && SETTINGS.anim.speed); setAnimFast(SETTINGS.anim && SETTINGS.anim.fast); setAnimFx(SETTINGS.anim && SETTINGS.anim.fx);
setReleases(Object.fromEntries(DEMO_BOARD.map(t => [t, true])));   // (the nine are released: Claw Machine and Shape Split too)
setFixedBoard(DEMO_BOARD);
obState.done = true; obState.speed = true;                // (no first-visit menu and no Speed offer; each game's "?" card still opens the first time it is played)

trackingInit();                                           // (error catching and the saved match's bookkeeping: nothing is sent anywhere)
settingsInit();
inputInit();
soundInit();
AI_CLOCK.now = () => performance.now();
paceInit();
initPlatform();
setClockTimer(setInterval(tick, 250));
freshVisit();                                             // a fresh visit starts from the menu's state...
if (holdingLocal()) abandonHeld();                        // ...a match left by a reload is let go (no report is sent: nothing is)
{ const v = normCpu(state.setup); v.pick = 'X'; v.level = 'easy'; state.setup.mode = 'two'; state.setup.vs = 'cpu'; }   // ...and on load the player is X against the computer on Easy, with no menu or setup between
if (!playComputer()) commit();                            // the match starts at once (the menu is still there if no game could be dealt)
SND.load();
if (window.TTC_DEMO_TEST) window.TTC_DEMO_DEBUG = { state, render, commit };   // (scripts/check-demo.js sets TTC_DEMO_TEST first: the match state to drive and read; nothing for a player)
