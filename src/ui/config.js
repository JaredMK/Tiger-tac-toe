// The page's fixed settings: its storage key and its switches (no imports, so any module may read them
// while the page loads).

/* ===================== UI: render everything from state ===================== */
export const KEY = 'tiger-tac-toe.v4';
// The app's version, in the match logs (the deploy writes the commit here: pages.yml; 'dev' anywhere else).
export const APP_VERSION = 'dev';

/* ===================== Accounts, matchmaking, the leaderboard, history =====================
 * Logging in (Google, or an email and a password) gives a player a username, a rating and a game
 * history. Find Match pairs strangers through the server (Cloud Functions), and for those games the
 * server is the only authority: a move goes to the `move` function, which checks it with the same
 * engine and makes every random choice. The phones read the public game (games/{id}/pub) and play
 * it back exactly like a friend game; hidden values stay on the server until the game reveals them.
 */
// Ratings and the leaderboard are switched off for now (the Cloud Functions have the same flag): no
// rating is shown anywhere and the Leaderboard is off the menu. Their code stays, behind this flag.
export const RATINGS_ENABLED = false;

// Contact support (Settings): the address players write to (December 2026: the privacy address, until a support mailbox exists).
export const SUPPORT_EMAIL = 'tictacchaos@gmail.com';
// What marks a Premium thing everywhere (a game out of the lineup, Your look): the star alone, in its ink disc, never the word (December 2026, Jared).
export const premStar = cls => `<i class="pstar ${cls}" role="img" aria-label="Premium"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1.6l2.6 5.5 6 .8-4.4 4.2 1.1 6L10 15.2l-5.3 2.9 1.1-6L1.4 7.9l6-.8z"/></svg></i>`;
