# Role Guard & Live App Links: Frontend Integration Guide

This guide explains how to integrate the **Cross-Role Login Guard (`403 ROLE_MISMATCH`)** in the **Partner App** and **Deep Links / App Links** in the **Flutter User App**.

---

## 1. Cross-Role Login Guard (Partner App)

### Backend Behavior
- `POST /api/partner/verify-otp` now accepts optional `kind` (`"astrologer"` or `"guru"`) in the request body and returns `kind` in the response.
- `POST /api/pandit/verify-otp` checks whether the mobile number already has a completed `Partner` account.
- If a number with a completed profile tries to sign in under the wrong type (Astrologer ↔ Guru ↔ Pandit), the backend returns **`403`** with **`code: "ROLE_MISMATCH"`** before issuing a token.
- New or incomplete accounts can still pick a type and finish registration. Older app builds that omit `kind` keep working for Astrologer/Guru and remain blocked from Pandit mix-ups.

### Partner App Steps
1. Send the user's login-screen selection as `kind` (`"astrologer"` or `"guru"`) to `POST /api/partner/verify-otp`.
2. **Remove any silent fallback** that retries a failed Pandit login as a Partner login (or vice versa).
3. Handle `403` with `code === 'ROLE_MISMATCH'`:
   - Display the backend's `message` (e.g., *"This number is registered as a Guru account. Please select Guru to sign in."*).
   - Navigate back to the login screen with the matching account type pre-selected.

---

## 2. Opening Live Links in the App (Flutter User App)

### Backend Endpoints & Env Setup
- `GET /.well-known/assetlinks.json` (Android App Links; returns `404` until env vars are set)
- `GET /.well-known/apple-app-site-association` (iOS Universal Links; returns `404` until env vars are set)
- `GET /l/:id` (Public share page — displays **"Open in Namah Astro app"** button once `APP_SCHEME` is configured)

Set these environment variables on your server (Render):
| Variable | Example | Purpose |
| :--- | :--- | :--- |
| `APP_SCHEME` | `namahastro` | Custom URL scheme for the Flutter app |
| `ANDROID_PACKAGE` | `com.namahastro.app` | Android `applicationId` |
| `ANDROID_SHA256` | `AA:BB:CC:...` | Signing SHA-256 fingerprint(s), comma-separated (use Play App Signing key for Play Store builds) |
| `IOS_APP_ID` | `TEAMID.com.namahastro.app` | Apple Team ID + bundle ID |
| `PLAY_STORE_URL` / `APP_STORE_URL` | `https://...` | Fallback store links |

### Flutter Native & Dart Setup
1. **Android (`AndroidManifest.xml`, inside main `<activity>`):**
   - Add an `intent-filter` with `android:autoVerify="true"` for `https://<YOUR_DOMAIN>/l/`.
   - Add an `intent-filter` for `namahastro://live`.
2. **iOS:**
   - Enable Associated Domain `applinks:<YOUR_DOMAIN>`.
   - Register URL scheme `namahastro` in `Info.plist`.
3. **Dart Link Handler:**
   - Use `app_links` to listen for incoming `/l/<id>` or `namahastro://live/<id>` links and route to the Upcoming Lives detail screen for `<id>`.

---

## 3. Verification Checklist
- [ ] Completed Guru trying to log in with `kind: "astrologer"` receives `403 ROLE_MISMATCH`.
- [ ] Completed Astrologer trying to log in with `kind: "guru"` receives `403 ROLE_MISMATCH`.
- [ ] Completed Pandit trying to log in as Partner (and vice versa) receives `403 ROLE_MISMATCH`.
- [ ] Matching `kind` logs in normally and returns `kind` in the response.
- [ ] After setting env vars, `/.well-known/assetlinks.json` and `/.well-known/apple-app-site-association` return `200`, and `/l/:id` shows the **Open in App** button.
