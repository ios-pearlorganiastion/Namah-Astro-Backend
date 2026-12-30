# Open the app from WhatsApp messages (deep links + automatic sign-in)

A WhatsApp message carries a short link like `https://api.namahastro.com/open/k3m9x2ab`.
- **App installed:** the phone opens the app directly on the right screen (booking, wallet, offer, product, blog...). If the user is not signed in, the link signs them in once, with no OTP.
- **App not installed:** the link goes to the Play Store. After install, the first app launch reads the link from the Play install referrer and opens the same screen.
- **Browser or computer:** goes to your website.

## Order
1. Backend (this zip, `be/`)
2. Domain verification (Section 3)
3. App (this zip, `app/`)
4. CRM changes (Section 5)

## 1. Backend
Copy `be/` into the backend project, then:
```
node scripts/apply-app-links-patch.js --dry-run
node scripts/apply-app-links-patch.js
node --test tests/appLinks.test.js
```
It mounts the routes in `app.js`, adds `POST /api/crm/links` to the CRM routes, and adds links to CRM events (backup `.bak-applinks`, `--revert` supported). Restart the backend.

Server environment variables (all optional except the two SHA/App ID values for verification):
```
APP_LINK_BASE_URL=https://api.namahastro.com
ANDROID_PACKAGE_NAME=com.astroshriyam.namah
ANDROID_SHA256_CERT_FINGERPRINTS=<SHA-256 of the Play App Signing certificate>
IOS_APP_ID=<TEAMID.bundle.id>            (only when an iOS app exists)
APP_STORE_URL=<App Store link>           (only when an iOS app exists)
APP_LINK_TTL_HOURS=48
APP_LINK_AUTO_LOGIN=true                 (false turns off sign-in through links)
```

What it adds:
| Item | Purpose |
|---|---|
| `GET /open/:code` | landing for people without the app (Play Store with install referrer) |
| `GET /.well-known/assetlinks.json` and `apple-app-site-association` | proves to the phone that your app owns the links |
| `POST /api/links/resolve` | the app turns a code into a target and, for signed-out users, a one-time session |
| `POST /api/crm/links` | the CRM or chatbot creates a link for a phone (or up to 500 phones) |
| CRM events | booking, wallet, order and payment events now include `open_link` and `open_code` |

Target types a link can open: `screen` (shop, cart, experts, pooja, wallet, kundli, matching, horoscope, live, orders, bookings, insights), `offer` (banner id), `coupon` (code), `product`, `category`, `blog`, `astrologer`.

Safety:
- Codes are random 8 characters and expire (default 48 h).
- A sign-in through a link works **once**, only for the phone number's own account, and never for deactivated accounts. It is rate limited.
- Anyone who gets the link before it is used could sign in, like any magic-link login. Set `APP_LINK_AUTO_LOGIN=false` if you do not want that, and users will then sign in with OTP.

## 3. Domain verification (needed for the app to open directly)
The host in the links must serve the two `.well-known` files from the backend. Do this once:
1. Play Console, then App integrity, then App signing: copy the **SHA-256 certificate fingerprint** into `ANDROID_SHA256_CERT_FINGERPRINTS`. If you also test with a debug or upload key, add it as well (comma separated).
2. Restart the backend and open `https://api.namahastro.com/.well-known/assetlinks.json` in a browser. It must show your package name and fingerprint.
3. Optional: use a shorter domain you own (such as `go.namahastro.com`) pointed to the same backend. Then change `APP_LINK_BASE_URL` and the manifest host below.

## 4. User app
Copy `app/lib/` (3 new files). Then:

**pubspec.yaml**
```yaml
  app_links: ^6.3.2
  play_install_referrer: ^0.5.0
```
(`url_launcher`, `get_storage` already exist.) Run `flutter pub get`.

**android/app/src/main/AndroidManifest.xml**, inside the `<activity android:name=".MainActivity" ...>` tag:
```xml
<meta-data android:name="flutter_deeplinking_enabled" android:value="false" />
<intent-filter android:autoVerify="true">
    <action android:name="android.intent.action.VIEW" />
    <category android:name="android.intent.category.DEFAULT" />
    <category android:name="android.intent.category.BROWSABLE" />
    <data android:scheme="https" android:host="api.namahastro.com" android:pathPrefix="/open" />
</intent-filter>
```
The `flutter_deeplinking_enabled=false` line matters: without it Flutter tries to open `/open/<code>` as a screen and shows an unknown-route page.

**iOS (when you ship iOS):** add `applinks:api.namahastro.com` under Associated Domains and set `FlutterDeepLinkingEnabled` to `false` in Info.plist.

**lib/main.dart**, add the import and, after `await GetStorage.init();`:
```dart
await DeepLinkService.instance.start();
```
**lib/features/splash/controller/splash_controller.dart**, in `_navigateNext`, just before `final hasToken = ...`:
```dart
await DeepLinkService.instance.resolvePendingWithin(const Duration(seconds: 3));
```
**lib/features/dashboard_controller.dart**, add inside the class:
```dart
@override
void onReady() {
  super.onReady();
  DeepLinkService.instance.openPendingTarget();
}
```
(import `../data/services/deep_link_service.dart` in each file.)

Flow: link tapped, app starts, splash resolves the code (and signs in if needed), the dashboard opens, and the target screen opens on top. If the app is already running, the link opens the screen straight away.

Notes:
- Offer links open the banner offer sheet from the earlier banners work.
- If the profile is incomplete after link sign-in, the usual register flow still applies.
- A signed-in user is never switched to another account by a link.

## 5. CRM changes (CRM developer)
1. **Events:** the backend already sends `open_link` and `open_code` inside `data` for `booking.*`, `wallet.*`, `order.*`, `payment.*` events. Trigger values can use `{open_code}` and `{open_link}`.
2. **Templates, URL button:** in Meta, add a button of type *Visit website* with a dynamic URL `https://api.namahastro.com/open/{{1}}`. When sending, the CRM must add the button component with the code as its text:
```json
{"type":"button","sub_type":"url","index":"0","parameters":[{"type":"text","text":"<open_code>"}]}
```
   In the trigger form, add a "Button value" field that accepts `{open_code}`. Do this for booking_confirmed, booking_reminder, booking_session_completed, and the offer templates.
3. **Chatbot or broadcast:** add a "Call the backend" action named `create_link`:
```
POST /links
{"phone":"{phone}","target":{"type":"screen","id":"wallet"}}
```
   Save `data.url` as `link_url` and use `{link_url}` in the bot message. For broadcasts, send `"phones":[...]` (up to 500) and map each response row's `url` to the contact.
4. For offers: `{"type":"offer","id":"<bannerId>"}` opens the offer sheet, `{"type":"coupon","id":"WELCOME50"}` saves the coupon and opens the cart.
5. Free-form chatbot messages inside the 24-hour window can contain the plain link right away, with no template change.

## Test
1. Create a link: `POST /api/crm/links` (backend API key header) with `{"phone":"91XXXXXXXXXX","target":{"type":"screen","id":"wallet"}}`.
2. Send the returned URL to yourself on WhatsApp and tap it on a phone: with the app installed it must open the wallet. Test signed in and signed out.
3. Uninstall the app, tap the link, install from the Play Store, open the app: the screen should open.
4. Tap the same link a second time while signed out: it opens the screen but does not sign in again.

## Honest status
- Backend: 8 of 8 new tests pass (in-memory stubs, no real MongoDB). The patch script was verified for apply, repeat and revert.
- Flutter code is **not compiled** (no SDK here): bracket-checked only. The `app_links` and `play_install_referrer` versions could not be checked against pub.dev from here; if `pub get` objects, use the latest versions it suggests.
- Domain verification and the install referrer only work on a real device with a release build signed by the Play key (or a Play internal-testing build). They cannot be tested from a debug build.
- CRM changes (URL button component, button value field, `create_link` action) are for your CRM developer; I have not seen the CRM code.
