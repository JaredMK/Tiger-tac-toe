# Premium sandbox checklist

**For 1.47.** 1.46 gives Premium free and sells nothing: the switch **Paid Premium** (Admin → Premium, `config/premiumSale`) is **Not selling**, so no price shows and no checkout starts. Everyone with an account before it is first set to **Selling** gets Premium free.

Run payments against [Tic Tac Chaos staging](https://staging.tictacchaos.com). Complete the real Apple sandbox tests on an iPhone using a staging build from Xcode.

## Set up in App Store Connect and on the Mac

1. Confirm the Paid Apps Agreement, tax and banking details, and In-App Purchase capability for `com.jaredkrosser.tictacchaos`.
2. Create the products with these IDs. Fill in the required metadata and localizations. Keep Family Sharing off for these products so access stays with the purchasing game account. Use the US prices below and confirm the Apple-provided price in each test storefront.

   | Product | Kind | US price | Product ID |
   |---|---|---|---|
   | Premium Monthly | One-month auto-renewable subscription | $0.99/month | `com.jaredkrosser.tictacchaos.premium.monthly` |
   | Premium Lifetime | Non-consumable | $12.99 | `com.jaredkrosser.tictacchaos.premium.lifetime` |

3. Configure the deployed `applePremiumNotifications` HTTPS URL from **Firebase Console → staging → Functions** as the **Sandbox Server URL**, version **2**, in the app's App Store Server Notifications setup. Production configuration is part of a future release.
4. Create separate Sandbox Apple Accounts for the two products and for ownership rejection tests. In the Xcode scheme, choose **None** for the StoreKit configuration. On the Mac, run `npm run ios:update -- staging --open`, then run against a registered iPhone. On the iPhone, sign in with the test Apple account in **Settings → Developer → Sandbox Apple Account**. Xcode's local StoreKit configuration uses a different signing environment from Apple's sandbox.
5. Make a fresh staging game account for each purchase test. The simple way, with no script: on staging's admin page, **Premium**, leave Premium **Launched** and switch **Paid Premium** to **Selling**, then create the account in the staging app. Accounts made after that moment get no free Premium, so the prices show. Switch it back to **Not selling** once every purchase test is done.

   With Premium **Hidden** or Paid Premium **Not selling**, use the script instead. Use a fresh email address you control for each purchase test account. From a checkout with `npm ci --prefix functions` completed and staging Firebase Admin credentials configured, create a disposable account and set its password through staging's **Forgot password** form. Choose a username on first sign-in. The script uses the exact cutoff timestamp and gives the account the `premiumTester` claim (not admin), so it sees Premium and can buy while the public switch is hidden. It cannot vote while hidden (votes then need an admin) and never reaches the admin page. Accounts made by the earlier script carry the admin claim: remove it (Firebase Console or a fresh account) before more testing.

   ```sh
   TTC_PROJECT=tic-tac-chaos-staging node scripts/seed-premium-sandbox.js you+monthly@example.com
   TTC_PROJECT=tic-tac-chaos-staging node scripts/seed-premium-sandbox.js you+lifetime@example.com
   ```

## Test on the iPhone and staging web

| Test | Expected result |
|---|---|
| Early real account, guest and exact cutoff | A real account created before Paid Premium was set to Selling gets lifetime access after migration or sign-in. A guest gets no grant. The test account created at the cutoff can buy. A founding-member staging admin sees **Included** under Settings. |
| Monthly | Open **Settings → Premium** on the monthly test account. Confirm the price and monthly terms, buy in Apple's sandbox, and confirm Premium appears. Sign into the same game account on staging web and check its membership. Try cancelling the purchase sheet before buying to confirm it leaves access unchanged. |
| Lifetime | Use a clean game account and Sandbox Apple Account. Confirm the localized one-time price, buy, and check access on iPhone and staging web. Check that the subscribed and lifetime accounts can both reach Restore Purchases. |
| Reinstall and restore | Delete the app from the device and reinstall the staging build. Sign into the original game account with the original Sandbox Apple Account active. Use **Restore Purchases** for each product and confirm the account retains access across iOS and web. Repeat restore to check that it is idempotent. |
| Ownership | Leave the original Sandbox Apple Account active. Switch to another Tic Tac Chaos account and attempt restore. The other game account stays free. Sign back into the original game account and restore successfully. Test switching game accounts while an Apple sheet is open as well. |
| Monthly renewal and expiration | Shorten the sandbox renewal interval and wait for a renewal. Check that the signed V2 notification advances access even with the app closed. Turn off auto-renew and confirm access lasts through the paid period, then expires on both clients. |
| Refund or revoke | On each paid staging test account, choose **Settings → Premium → Request sandbox refund** and complete Apple's sheet. Check that the signed V2 notification withdraws only the Apple grant. Run a second pass with an overlapping admin grant. It must stay active after an Apple refund, and removing it must leave any valid paid access intact. |
| Environment isolation | Confirm the transaction appears only in the staging Firebase project. Automated tests cover rejection of a Sandbox transaction in Production (from every account but App Review's, below) and of a Production transaction in staging. A production-targeted TestFlight build also receives sandbox transactions, so use the staging build for these purchases. |

Delete the disposable game accounts after testing, and use Apple's Sandbox Account tools to clear their purchase history before a fresh run. Account deletion removes game access but keeps a hashed record that prevents another game account from claiming the same purchase.

Before a public release, configure the Production V2 notification URL and arrange the existing-account backfill in the production Firebase project.

## App Review's account

Apple reviews purchases in its sandbox, on the production build. Production therefore takes a Sandbox purchase from one kind of account alone: one holding the `premiumTester` claim, read from Firebase Auth at each purchase (`functions/apple-premium.js` `reviewer`). Every other account's Sandbox purchase is refused there, and staging never takes a Production purchase. The account also sees Premium while it is hidden from players, and never becomes a founding member, so it always sees the prices.

1. In the production game, sign up with email and a password, and pick a username (for example AppleReview).
2. On GitHub: **Actions → Make review account → Run workflow**, on `main`, with that username and `production`.
3. Log out and in again with it, then check that Settings → Premium shows both prices.
4. Put the email and password in App Store Connect, App Review Information (never in this repository), with the note in `docs/app-review-note.md`.

Run the same workflow with **revoke** to close it. A purchase already made keeps its Premium until it runs out. App Store Connect has one Sandbox notification URL and it points at staging, so a reviewer's sandbox renewals reach production only when the app checks again (Restore Purchases does).
