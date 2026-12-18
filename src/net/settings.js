// Public game settings. Apply the last known values synchronously, then refresh just the
// registered paths that exist. config also holds admin history: never fetch its whole tree.
import { configured, fb, FIREBASE_CONFIG, loadFirebase } from './connect.js';
import { KEY } from '../ui/config.js';

const appCheck = () => !window.TTT_FIREBASE && window.TTC_ENV && window.TTC_ENV.appCheckKey;
async function read(path, shallow = false) {
  try { return await readOnce(path, shallow); }
  catch (e) {
    if (navigator.onLine === false) throw e;
    await new Promise(r => setTimeout(r, 1500));
    return readOnce(path, shallow);
  }
}
async function readOnce(path, shallow) {
  const hook = window.TTT_FIREBASE, c = hook && hook.config || FIREBASE_CONFIG;
  if (appCheck()) {
    const { m, db } = fb || await loadFirebase();   // the SDK initializes App Check before database access
    return (await m.get(m.ref(db, path))).val();
  }
  const url = hook && hook.emulator
    ? new URL(`http://${hook.emulator.host}:${hook.emulator.port}/${path}.json?ns=${c.projectId}-default-rtdb`)
    : new URL(`${c.databaseURL}/${path}.json`);
  if (shallow) url.searchParams.set('shallow', 'true');
  const r = await fetch(url.href, { cache: 'no-store', signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

const record = v => v && typeof v === 'object' && !Array.isArray(v);
const latest = new Map();
// [database name, setter, clear when absent, legacy local name]. News alone also refreshes on the menu.
export async function loadSettings(entries) {
  const token = {};
  const settings = entries.map(([name, set, clear, local = name]) => {
    latest.set(name, token);
    const key = KEY + '.' + local + 'cfg';
    try { const v = JSON.parse(localStorage.getItem(key)); if (record(v)) set(v); } catch (e) { /* none kept */ }
    return { name, set, clear, key };
  });
  if (!configured()) return;
  // A shallow REST read lists key names alone. Never request absent tuning cards. The SDK
  // has no shallow reads, so use the same bounded queue directly under App Check.
  let keys;
  if (settings.length > 1 && !appCheck()) {
    try { keys = await read('config', true) ?? {}; } catch (e) { return; }
    if (!record(keys)) return;
  }
  async function worker() {
    while (settings.length) {
      const { name, set, clear, key } = settings.shift();
      if (latest.get(name) !== token) continue;
      try {
        const v = keys && !Object.hasOwn(keys, name) ? null : await read('config/' + name);
        if (latest.get(name) !== token) continue;
        if (!record(v) && !(v === null && clear)) continue;
        set(v);
        if (v === null) localStorage.removeItem(key);
        else localStorage.setItem(key, JSON.stringify(v));
      } catch (e) { /* offline, malformed or storage full: still apply the others */ }
    }
  }
  await Promise.all(Array.from({ length: Math.min(settings.length, 3) }, worker));
}
