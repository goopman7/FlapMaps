# FlapMaps — Phone Testing & Google Play Store Launch Checklist (2026)

## Phase 1: Instant Phone Testing (5 Minutes — No App Store Wait)
1. Push v8 (`src/`, `public/`, and the 4 `<head>` tags in `index.html`) to `main` on GitHub and wait for Vercel to finish deploying.
2. Open your live Vercel HTTPS URL on an **Android phone (Chrome)**:
   - Tap the three-dot menu → **Add to Home screen → Install app**.
   - Launch from your home screen: confirm fullscreen mode, **Night Mode High-Contrast**, **Satellite toggle**, **My LZs**, **In-Flight PITSTOP**, and **Android Back button** closing modals cleanly.
3. On an **iPhone (Safari)**:
   - Tap **Share → Add to Home Screen** to test layout, GPS, and wake lock.
4. Verify your hosted URLs all return `200 OK`:
   - `/manifest.json`
   - `/sw.js`
   - `/.well-known/assetlinks.json`
   - `/terms.html`
   - `/privacy.html`
   - `/delete-account.html`

## Phase 2: Package Android App Bundle (.aab) via PWABuilder
1. Go to **https://www.pwabuilder.com**, enter your live Vercel URL, and click **Start**.
2. Confirm the **Manifest**, **Service Worker**, and **Security** checks all pass.
3. Click **Package for Stores → Android → Generate Package**:
   - **Package ID:** `app.flapmaps.twa` (or your reverse-domain ID — must match `public/.well-known/assetlinks.json`).
   - **Display Mode:** `Standalone` (fullscreen TWA).
   - **Target SDK / API Level:** **Android 16 (API 36)** or higher (required by Google Play as of August 31, 2026).
   - **Signing Key:** Generate a new keystore and **back up the keystore file + passwords safely** (you need them for updates).
4. Download the generated ZIP containing your signed `.aab` bundle.

## Phase 3: Google Play Console & Digital Asset Links (Remove Browser Bar)
1. Create a new app in **Google Play Console** (`FlapMaps`).
2. Complete **App Content** disclosures:
   - **Privacy Policy URL:** `https://YOUR-DOMAIN/privacy.html`
   - **Account/Data Deletion URL:** `https://YOUR-DOMAIN/delete-account.html`
   - **Data Safety Form:** Disclose **Precise & Approximate Location** (foreground app functionality only, not sold, not shared for ads).
   - **Content Rating:** Complete the IARC questionnaire (Navigation/Utility).
3. Upload your `.aab` to **Internal testing** first to test on your own phone immediately.
4. Once uploaded, go to **Setup → App signing** in Play Console and copy the **SHA-256 certificate fingerprint** (App signing key).
5. Paste that SHA-256 fingerprint (and exact `package_name`) into `public/.well-known/assetlinks.json`, commit & push to `main`, and verify via Google's Statement List Generator / Tester so Chrome hides the URL bar in your installed app.

## Phase 4: Closed Testing -> Production
- **Personal Play Console Accounts (created after Nov 13, 2023):** Run a **Closed Testing** track with at least **12 testers continuously opted in for 14 consecutive days** (recruit 16–20 testers so dropouts don't reset the streak, and ship at least one feedback-driven update around Day 7–10 before applying for Production).
- **Organization Play Console Accounts (LLC + free D-U-N-S number):** Exempt from the 12-tester/14-day closed testing gate and provides stronger personal asset separation before accepting paid subscriptions.

## Phase 5: Billing & Legal Notes Before Charging Money
- Avoid raw **$0.50/month** card billing on Stripe (2.9% + $0.30 eats >60% in fees); use **$5.99/year** ($0.50/mo equivalent) or **$1.99/quarter** instead, and use Google Play Billing for Android in-app subscriptions.
- Form an LLC before collecting paid subscriptions and have an aviation/business attorney review `public/terms.html` for your state.
