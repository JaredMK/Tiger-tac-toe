'use strict';

// The deploy workflow runs this once per environment after deploying the database rules and functions.
// TTC_PROJECT identifies the environment. GOOGLE_APPLICATION_CREDENTIALS is its service-account key.
const admin = require('../functions/node_modules/firebase-admin');
const NEWS = require('../functions/news.js');
const { projects } = JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname, '..', '.firebaserc'), 'utf8'));

const projectId = process.env.TTC_PROJECT;
(async () => {
  if (!projectId || ![projects.staging, projects.production].includes(projectId)) throw new Error('Set TTC_PROJECT to the staging or production project ID.');
  admin.initializeApp({ projectId, databaseURL: `https://${projectId}-default-rtdb.firebaseio.com` });
  let writer;
  const news = NEWS.store(admin.database(), () => (writer ??= NEWS.writerApp(admin)).database());
  try {
    const count = await news.backfill();
    console.log(count === null ? 'The news archive was already back-filled.' : `Back-filled ${count} recent updates.`);
  } finally {
    await Promise.all(admin.apps.map(app => app.delete()));
  }
})().catch(e => { console.error(`::error::News archive backfill failed: ${e.message}`); process.exitCode = 1; });
