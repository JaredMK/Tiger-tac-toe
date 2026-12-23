// Apple's Game Center, in the iPhone app alone (December 2026: ios/App/App/GameCenterPlugin.swift). It keeps the
// player's achievements (ui/achievements.js); nothing of theirs comes back to the page or our server. On the web, or in
// an app built before the plugin, everything here does nothing. A guest has no stats on an account, so is never asked.
import { achievementProgress } from '../ui/achievements.js';
import { plugin } from './platform.js';

const gc = () => plugin('GameCenter');
export const gameCenterOn = () => !!gc();
export let gcNote = false;                                       // the Achievements button was tapped with nobody signed in to Game Center
let asked = false, latest = null, sent = '', sending = false;

// Sign in, once a visit: iOS remembers the answer, and shows its own sheet only to someone it has not asked yet.
export function gcSignIn() {
  const p = gc();
  if (!p || asked) return;
  asked = true;
  Promise.resolve(p.signIn()).catch(() => { asked = false; });
}
// The stats as just read from the server. What is already sent is not sent again; what could not be (offline, not signed
// in) goes with the next read. The plugin itself only ever raises a player's progress.
export async function gcReport(d) {
  const p = gc();
  if (!p || !d) return;
  latest = d;
  if (sending) return;
  sending = true;
  try {
    while (latest) {
      const progress = achievementProgress(latest), key = JSON.stringify(progress);
      latest = null;
      if (key === '{}' || key === sent) continue;
      const r = await p.report({ progress });
      if (r && r.signedIn) sent = key;
    }
  } catch (e) { /* (the next read tries again) */ } finally { sending = false; }
}
// The profile's Achievements button: Game Center's own page, over the game.
export async function gcOpen(render) {
  const p = gc();
  if (!p) return;
  let on = false;
  try { on = !!(await p.open()).signedIn; } catch (e) { /* (as not signed in) */ }
  if (gcNote === !on) return;
  gcNote = !on; render();
}
