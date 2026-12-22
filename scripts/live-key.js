'use strict';
// Once, on the Mac that builds the app: the keys that sign its live updates (scripts/build-live.js), one per environment.
//   npm run live:key              both environments
//   npm run live:key -- staging   one of them
//   npm run live:key -- --new     new keys in place of the ones there (every installed app then needs a new App Store build)
// The public half stays in ios-config/ beside the Firebase files (npm run ios:update puts it in the app). The private half
// is never written to a file or shown: it goes to the clipboard, to be pasted into GitHub (or straight there with the gh
// command, where it is installed and logged in), and from there only the environment's own deploy can use it.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const readline = require('node:readline/promises');
const ROOT = path.join(__dirname, '..'), DIR = path.join(ROOT, 'ios-config'), NAME = 'LIVE_UPDATE_KEY', REPO = 'JaredMK/Tiger-tac-toe';
const pubFile = env => path.join(DIR, `live-update.${env}.pem`);
const makePair = () => crypto.generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'pkcs1', format: 'pem' }, privateKeyEncoding: { type: 'pkcs1', format: 'pem' } });
const feed = (cmd, args, input) => spawnSync(cmd, args, { input, stdio: ['pipe', 'ignore', 'ignore'] }).status === 0;

async function main() {
  const args = process.argv.slice(2), envs = ['staging', 'production'].filter(e => !args.some(a => /^(staging|production)$/.test(a)) || args.includes(e));
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    for (const env of envs) {
      if (fs.existsSync(pubFile(env)) && !args.includes('--new')) { console.log(`${env}: there is a key already (ios-config/${path.basename(pubFile(env))}). Nothing to do.`); continue; }
      const { publicKey, privateKey } = makePair();
      if (feed('gh', ['secret', 'set', NAME, '--env', env, '--repo', REPO], privateKey)) console.log(`${env}: saved in GitHub.`);
      else {
        if (!feed('pbcopy', [], privateKey)) throw new Error('could not reach the clipboard (run this on the Mac)');
        const page = `https://github.com/${REPO}/settings/environments`;
        feed('open', [page], '');
        console.log(`\n${env}: the key is on the clipboard. In GitHub (${page}):\n  1. Open the "${env}" environment.\n  2. Environment secrets > Add environment secret.\n  3. Name: ${NAME}   Value: paste (Cmd-V). Then Add secret.`);
        await rl.question('Press Enter here once it is saved. ');
        feed('pbcopy', [], '');                                  // (off the clipboard again)
      }
      fs.mkdirSync(DIR, { recursive: true });
      fs.writeFileSync(pubFile(env), publicKey);                  // (last: a run given up part way is simply run again)
      console.log(`${env}: done. The app's half is in ios-config/${path.basename(pubFile(env))}; keep it (the next App Store builds need it too).`);
    }
    console.log('\nNext: npm run ios:update, then run or archive the app in Xcode.');
  } finally { rl.close(); }
}
module.exports = { makePair, pubFile };
if (require.main === module) main().catch(e => { console.error('live:key: ' + e.message); process.exit(1); });
