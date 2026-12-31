// Keeps the Functions emulator small while the server tests run (.github/workflows/deploy.yml; a cloud session too): it keeps one
// idle worker process (about 100 MB) per function it has ever called, about 100 by the end, and a release has twice lost its runner there.
// Every 4 s: each worker's CPU time; a worker quiet for IDLE_MS is idle. Above HIGH workers, the longest-idle ones are
// stopped until LOW are left (the emulator's pool drops a worker that exited and starts a new one when next needed).
const fs = require('fs');
const HIGH = Number(process.env.EMU_HIGH || 48), LOW = Number(process.env.EMU_LOW || 30), IDLE_MS = 25000;
const seen = new Map();   // pid -> { cpu, quietSince }
let killed = 0, peak = 0;
function workers() {
  const out = [];
  for (const d of fs.readdirSync('/proc')) {
    if (!/^\d+$/.test(d)) continue;
    try {
      const cmd = fs.readFileSync(`/proc/${d}/cmdline`, 'utf8');
      if (!cmd.includes('functionsEmulatorRuntime')) continue;
      const st = fs.readFileSync(`/proc/${d}/stat`, 'utf8'), rest = st.slice(st.lastIndexOf(')') + 2).split(' ');
      out.push({ pid: Number(d), cpu: Number(rest[11]) + Number(rest[12]) });   // utime + stime (fields 14 and 15)
    } catch (e) { /* gone meanwhile */ }
  }
  return out;
}
const tick = () => {
  const now = Date.now(), ws = workers();
  peak = Math.max(peak, ws.length);
  const live = new Set(ws.map(w => w.pid));
  for (const pid of [...seen.keys()]) if (!live.has(pid)) seen.delete(pid);
  for (const w of ws) {
    const s = seen.get(w.pid);
    if (!s) seen.set(w.pid, { cpu: w.cpu, quietSince: now });
    else if (w.cpu - s.cpu > 1) { s.cpu = w.cpu; s.quietSince = now; }
  }
  if (ws.length > HIGH) {
    const idle = ws.map(w => ({ pid: w.pid, idle: now - seen.get(w.pid).quietSince })).filter(w => w.idle >= IDLE_MS).sort((a, b) => b.idle - a.idle);
    for (const w of idle.slice(0, ws.length - LOW)) { try { process.kill(w.pid); killed++; seen.delete(w.pid); } catch (e) { /* gone */ } }
    console.log(new Date().toISOString().slice(11, 19), 'workers', ws.length, 'idle', idle.length, 'stopped so far', killed);
  }
};
setInterval(tick, 4000);
process.on('SIGTERM', () => { console.log('watch done: peak', peak, 'workers; stopped', killed); process.exit(0); });
