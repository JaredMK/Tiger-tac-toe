// Only the mover requests cues. All times used to draw and record input after
// the server's start handshake live on the monotonic animation clock.
import { call, serverNow } from './connect.js';

export async function redStart(game, square, callback) {
  const r = await call('move', { game, square, kind: 'redStart' });
  if (!r.ok) throw new Error(r.reason);
  const start = performance.now() + r.start - Math.max(r.sent, Math.min(r.sent + 150, serverNow()));
  const fakes = [];
  async function listen() {
    for (;;) {
      const msg = await call('move', { game, square, kind: 'redCue', start: r.start, index: fakes.length });
      if (!msg.ok) throw new Error(msg.reason);
      if (!msg.fake) return { fakes, wake: msg.wake, open: msg.open };
      fakes.push(msg.fake);
    }
  }
  setTimeout(() => listen().then(callback, () => callback(null)), 0);
  // A press can be lifted while waiting for the scheduled start. Coalesce
  // pre-start changes and commit the actual state when the clock begins.
  let pending;
  function edge(times) {
    clearTimeout(pending);
    if (!times.length) return;
    const snapshot = times.slice();
    pending = setTimeout(async () => {
      const data = { game, square, kind: 'redEdge', start: r.start, times: snapshot };
      // A short network interruption can lose the acknowledgement. A repeated
      // prefix is harmless, and a failed write can resume from the server log.
      try {
        const reply = await call('move', data).catch(() => call('move', data));
        if (!reply.ok) callback(null);
      } catch { callback(null); }
    }, Math.max(0, start - performance.now()));
  }
  return { start, fakes, times: r.times, edge, expired: r.expired };
}
