# App Review note (1.46, December 2026)

Paste everything under the line into App Store Connect → App Review Information → Notes. The demo account's login goes in
that page's own sign-in fields, never in this repository. How to make the account: `docs/premium-sandbox.md`, "App
Review's account".

---

Tic Tac Chaos is tic-tac-toe where every square is a mini-game: win the mini-game to claim the square, three squares in
a row win the match.

SIGNING IN IS OPTIONAL. Computer (on the main menu) and Friend → Same phone work without an account. An account is used
for online play, stats and Premium. The very first launch shows one Play button; the full menu appears once that first
match has started and you return to it, or once you log in.

DEMO ACCOUNT. Please use the email and password in the sign-in fields. Tap Log in at the top right of the main menu (or
"Have an account? Log in" on the first launch).

IN-APP PURCHASES. This version adds Tic Tac Chaos Premium, bought in either of two ways:
- Monthly, $0.99 a month, renews until canceled (com.jaredkrosser.tictacchaos.premium.monthly)
- Lifetime, $12.99 once (com.jaredkrosser.tictacchaos.premium.lifetime)

To see it: log in with the demo account, tap the gear at the top left of the main menu, then Premium → View. The same card
has Restore Purchases, the Terms of Use and the Privacy Policy, and Manage subscription once subscribed.

Premium is visible only to the demo account during review. We will turn it on for all players once this version is live, so
that nobody sees it before their app supports it. Nothing else about it changes when we do. People who have an account by
December 31, 2026 will get Premium free as a thank-you to early players.

Premium gives accessories for your X and O, a vote on which mini-games join and leave, early and past mini-games to play,
and a PRO tag beside your name. It never affects who wins.

ONLINE PLAY needs two people. With two devices: Friend → Challenge a friend → Invite someone new gives a code, which the
other device enters under Friend, in the code box. The game starts when they join. With one device, Computer shows every part of a match.

OTHER PLAYERS. Players see each other's usernames and can send emoji reactions in a match. We may also turn on typed match
chat after launch, between two players with accounts. Usernames and messages go through a word filter, messages cannot carry
links or phone numbers, and any player can be blocked or reported from their profile. Reports are emailed to us.

DELETING AN ACCOUNT. Gear → Delete account, at the foot of the screen. For an account made with Sign in with Apple, the
Apple token is revoked too.

LUCK MINI-GAMES. Some mini-games use luck (a number wheel, dice, a coin flip, a peg board, a card game of War, a claw
machine). They are only ways to win a square of tic-tac-toe:
- No real money or wagering, no virtual currency, no chips or credits. Premium does not change their odds.
- No prizes: nothing is won, exchanged or carried out of the game.
- No ads and no links to gambling services.
We answered the age rating's Simulated Gambling question as Infrequent/Mild on that basis.

Support: tictacchaos@gmail.com
