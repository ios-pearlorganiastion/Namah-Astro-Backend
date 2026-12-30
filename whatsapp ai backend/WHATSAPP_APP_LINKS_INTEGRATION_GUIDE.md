# WhatsApp App Links — Integration & Testing Guide

## 1. Overview
This integration enables **WhatsApp short deep links** (`https://<baseUrl>/open/<code>`) so users tapping a WhatsApp button or chatbot message jump straight to the right screen in the **Namah Astro** app:

- **App installed:** Opens the target screen directly (`bookings`, `wallet`, `orders`, `offer`, `coupon`, `product`, `category`, `blog`, `astrologer`, etc.). If the user is signed out and `APP_LINK_AUTO_LOGIN=true`, it performs a **one-time auto sign-in** (no OTP).
- **App not installed (Android):** Redirects to the Google Play Store with `referrer=link_code=<code>` so the first launch opens the exact promised screen.
- **Desktop / Browser:** Redirects to your website.

### What Was Changed Safely
- **New files:** `models/AppLink.js`, `services/appLinkService.js`, `controllers/appLinkController.js`, `routes/appLinkRoutes.js`, `scripts/apply-app-links-patch.js`, `tests/appLinks.test.js`.
- **Merged route:** `routes/wellKnownRoutes.js` now serves **both** `/l/*` (existing Live Share links) and `/open/*` (WhatsApp links) and accepts both env var pairs (`ANDROID_PACKAGE` / `ANDROID_PACKAGE_NAME`, `ANDROID_SHA256` / `ANDROID_SHA256_CERT_FINGERPRINTS`).
- **Patched files (backed up with `.bak-applinks`):** `app.js`, `routes/crmRoutes.js`, and `services/bookingEventsService.js` (adds optional `open_code` and `open_link` to CRM events with safe `.catch(() => ({}))` fallback).
- **Tests verified:** `tests/appLinks.test.js` (8/8 passed) and `tests/liveAppLink.test.js` (5/5 passed).

---

## 2. Environment Variables (Render Dashboard / `.env`)
```env
APP_LINK_BASE_URL=https://namah-astro-backend.onrender.com
ANDROID_PACKAGE_NAME=com.astroshriyam.namah
ANDROID_SHA256_CERT_FINGERPRINTS=<SHA-256 from Play Console>
APP_LINK_TTL_HOURS=48
APP_LINK_AUTO_LOGIN=true

# Optional (iOS only)
IOS_APP_ID=<TEAM_ID>.<bundle.id>
APP_STORE_URL=<App Store link>
```

### Credentials to Collect From Flutter Developer
1. **`ANDROID_PACKAGE_NAME`** — `applicationId` from `android/app/build.gradle`.
2. **`ANDROID_SHA256_CERT_FINGERPRINTS`** — Play App Signing SHA-256 from **Google Play Console → App integrity → App signing** (plus debug/upload SHA-256 for pre-release testing).
3. **`IOS_APP_ID`** *(optional, iOS only)* — `<TEAM_ID>.<bundle.id>`.

---

## 3. API Endpoints Reference

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| `GET` | `/.well-known/assetlinks.json` | Public | Android App Links domain verification |
| `GET` | `/.well-known/apple-app-site-association` | Public | iOS Universal Links verification (`/l/*` and `/open/*`) |
| `GET` | `/open/:code` | Public | Landing/redirect for users without the app (Play Store referrer / App Store / Website) |
| `POST` | `/api/links/resolve` | Public (30 req/min) | App exchanges `code` for target screen + optional one-time session |
| `POST` | `/api/crm/links` | `X-Backend-Api-Key` | CRM / chatbot creates 1 link (`phone`) or batch up to 500 (`phones`) |

### Supported Target Types
- `screen` — `shop`, `cart`, `experts`, `pooja`, `wallet`, `kundli`, `matching`, `horoscope`, `live`, `orders`, `bookings`, `insights`
- `offer` — banner ID
- `coupon` — coupon code (e.g., `WELCOME50`)
- `product`, `category`, `blog`, `astrologer` — respective entity ID

---

## 4. Flutter App Setup (For App Developer)
1. Add dependencies to `pubspec.yaml` and run `flutter pub get`:
   ```yaml
   app_links: ^6.3.2
   play_install_referrer: ^0.5.0
   ```
2. Copy the 3 Dart files from `whatsapp api backend/app/lib/`:
   - `lib/core/utils/link_action.dart`
   - `lib/data/repositories/app_link_repository.dart`
   - `lib/data/services/deep_link_service.dart`
3. Update `android/app/src/main/AndroidManifest.xml` inside `<activity android:name=".MainActivity">`:
   ```xml
   <meta-data android:name="flutter_deeplinking_enabled" android:value="false" />
   <intent-filter android:autoVerify="true">
       <action android:name="android.intent.action.VIEW" />
       <category android:name="android.intent.category.DEFAULT" />
       <category android:name="android.intent.category.BROWSABLE" />
       <data android:scheme="https" android:host="namah-astro-backend.onrender.com" android:pathPrefix="/open" />
   </intent-filter>
   ```
4. Wire 3 lifecycle hooks:
   - `main.dart` (after `await GetStorage.init();`): `await DeepLinkService.instance.start();`
   - `splash_controller.dart` (before checking `hasToken`): `await DeepLinkService.instance.resolvePendingWithin(const Duration(seconds: 3));`
   - `dashboard_controller.dart` (`onReady()`): `DeepLinkService.instance.openPendingTarget();`
5. Build a **Play-signed release / internal-testing build** to test direct opening and Play Install Referrer (debug builds cannot verify App Links).

---

## 5. CRM & Meta Template Setup
1. **Dynamic URL Button:** In Meta WhatsApp Manager, add a *Visit website* button with URL `https://<APP_LINK_BASE_URL>/open/{{1}}`.
2. **Send Button Component:** Pass `{open_code}` from CRM events (`booking.*`, `wallet.*`, `order.*`, `payment.*`):
   ```json
   { "type": "button", "sub_type": "url", "index": "0", "parameters": [{ "type": "text", "text": "<open_code>" }] }
   ```
3. **Chatbot / Broadcast:** Call `POST /api/crm/links` with header `X-Backend-Api-Key` and send `data.url` in free-form messages inside the 24-hour window.

---

## 6. Postman Testing Checklist
1. Import `whatsapp_app_links_postman_collection.json`.
2. Set variables: `baseUrl`, `backendApiKey` (your `BACKEND_API_KEY`), `phone`, and `linkCode`.
3. Run **Domain Verification → Asset Links** & **Apple App Site Association** (confirm `200 OK` after env vars are set).
4. Run **CRM → Create Single Link** (copy `data.code` into `linkCode`).
5. Run **Public / App → Resolve Link** with `needsSession: true` (verify target & one-time session).
6. Run **Resolve Link** a second time with the same `linkCode` (verify it still returns target, but does **not** issue a second session).

---

## 7. Rollback
To revert patched files at any time:
```powershell
node scripts/apply-app-links-patch.js --revert
```
`routes/wellKnownRoutes.js.bak-applinks` is also saved for restoring the original `/.well-known` handler.
