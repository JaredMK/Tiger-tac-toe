#!/usr/bin/env node
'use strict';
// Production's live settings for the offline demo (npm run demo:snapshot, then npm run build:demo): the public config nodes
// the game itself reads at start (config/tune, ai, anim, versions; public read, no key needed) written to
// scripts/demo-settings.json, the demo's nine games' own settings only. Run it where firebaseio.com is reachable; the demo
// build bakes the file in (the code's own defaults without it). Commit the file to keep the demo's settings with the repo.
const fs = require('node:fs');
const path = require('node:path');
const { demoBoard } = require('./build-demo.js');
const DB = 'https://tic-tac-chaos-default-rtdb.firebaseio.com';
async function node(name) {
  const r = await fetch(`${DB}/config/${name}.json`, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`config/${name}: HTTP ${r.status}`);
  return r.json();
}
(async () => {
  const types = demoBoard(), out = { fetchedAt: new Date().toISOString().slice(0, 10), project: 'tic-tac-chaos', tune: {}, versions: {}, ai: null, anim: null };
  const [tune, versions, ai, anim] = await Promise.all(['tune', 'versions', 'ai', 'anim'].map(node));
  for (const t of types) { if (tune && tune[t]) out.tune[t] = tune[t]; if (versions && versions[t] != null) out.versions[t] = versions[t]; }
  out.ai = ai || null; out.anim = anim || null;
  const file = path.join(__dirname, 'demo-settings.json');
  fs.writeFileSync(file, JSON.stringify(out, null, 2) + '\n');
  console.log(`Wrote ${path.relative(process.cwd(), file)}: settings of ${Object.keys(out.tune).length} of the demo's ${types.length} games${ai ? ', the computer\'s weights' : ''}${anim ? ', the pace' : ''}.`);
})().catch(e => { console.error('Could not read production\'s settings: ' + (e && e.message || e)); process.exit(1); });
