# Namah Astro Partner App: test-issue fixes

Two zips, both in your project's folder structure:

- `Partner_App_Fixes.zip`: copy over the partner (Expo) project.
- `Backend_RoleGuard_AppLink.zip`: copy over the backend project, then run two patch scripts.

**Diff before you overwrite.** The screens are full files built from the last versions I delivered. If you edited any of them since, compare first. Three files are new and can be copied directly: `panditJiEditProfile.tsx`, `panditProfileApi.js`, `partnerLoginApi.js`.

After copying run `npx expo start -c` (clears the Metro cache).

## Status of each issue

| # | Issue | Fix |
|---|-------|-----|
| 1 | Pandit profile not editable | New screen `panditJiEditProfile.tsx` and an **Edit** button on the profile. Editable: photo, name, city, experience, vedic education, languages, min pooja fee, samagri toggle, bio. The backend `PUT /api/pandit/profile` already existed. The profile reloads when you come back to it. |
| 2 | "View All" gave an unmatched-route error | `panditDashboard.tsx` pushed `/Screens/PanditJiPooja`. The real route is `/Screens/panditDashboard/panditJiPooja`. One-line fix. |
| 3 | Live chat input hidden by keyboard | `active-live.tsx` no longer uses `KeyboardAvoidingView` on an absolutely positioned view. It listens to the keyboard, measures the input bar and lifts it only by the overlap, so it also works when Android already resizes the window. |
| 4 | Live link opens only in the browser | See "Issue 4". Needs backend work and user-app config. |
| 5 | Pull-to-refresh | Added to gallery, help, cabin and payouts. The others already had it. See the skipped list. |
| 6 | Scheduled bookings missing under "All" | `clients.tsx`: "All" now shows a SCHEDULED section (pending requests) above the consultations. Pull-to-refresh refreshes both lists. Tab switches clear stale data and ignore late responses. |
| 7 | Cross-role login | See "Issue 7". |

## Issue 7: login role guard

Each mobile number belongs to one account type: Astrologer, Guru or Pandit Ji.

- The login screen's selection is sent to the server as `kind`.
- If the number is already registered with a completed profile as a different type, the server returns `403 ROLE_MISMATCH` before issuing a token. The app shows "This number is registered as a Guru account. Please select Guru to sign in." and returns to the login screen with the right type pre-selected.
- A number registered as Pandit cannot sign in as Astrologer or Guru, and the reverse.
- New numbers, and numbers whose registration isn't finished, can still choose a type and register.
- Old app builds that don't send `kind` keep working for Astrologer and Guru. They are still blocked from Pandit mix-ups.
- I removed the old silent fallback in `verify.tsx`, where a failed Pandit login was retried as a partner login and the reverse. That fallback was itself a cross-role leak.

Backend steps (from the backend root):

```
node scripts/apply-partner-role-guard-patch.js --dry-run
node scripts/apply-partner-role-guard-patch.js
```

It edits `controllers/Patner/partnerAuth.js` and `controllers/Pandit/panditAuthController.js` with exact-match edits, writes `.bak-roleguard` backups, and changes nothing if a match fails. `--revert` restores the backups. The zip also has an updated `tests/phase0Security.test.js` (it needed model stubs for the new check) and a new `tests/partnerRoleGuard.test.js`.

Note: a Guru registered before the `kind` field existed would have defaulted to `astrologer`. Check those records in the admin panel if any exist.

## Issue 4: opening live links in the app

The share page (`/l/<id>`) is a web page. A link only opens an app if the user app (viewers use the Flutter app) declares that it handles the link and the server confirms it. That needs details only you have, so everything is env-driven and nothing changes until you set them.

Backend:

1. Copy the zip. Run `node scripts/apply-app-link-patch.js` (mounts `/.well-known`).
2. Set env vars:
   - `APP_SCHEME` (for example `namahastro`)
   - `ANDROID_PACKAGE` (the user app's applicationId)
   - `ANDROID_SHA256` (signing certificate fingerprint(s), comma separated; use the Play App Signing key if you publish on Play)
   - `IOS_APP_ID` (`TEAMID.bundle.id`)
   - `PLAY_STORE_URL` / `APP_STORE_URL` (already used)
3. The share page then shows an "Open in Namah Astro app" button. Android gets an `intent://` link with the Play Store as fallback. iOS gets the custom-scheme link. `/.well-known/assetlinks.json` and `/.well-known/apple-app-site-association` are served from the same vars. This only works if your domain serves `/l/*` and `/.well-known/*` directly (no redirect).

Flutter user app, one-time setup (I haven't seen its native files, so check names):

- Android `AndroidManifest.xml`, inside the main `<activity>`:
```xml
<intent-filter android:autoVerify="true">
  <action android:name="android.intent.action.VIEW"/>
  <category android:name="android.intent.category.DEFAULT"/>
  <category android:name="android.intent.category.BROWSABLE"/>
  <data android:scheme="https" android:host="YOUR_DOMAIN" android:pathPrefix="/l/"/>
</intent-filter>
<intent-filter>
  <action android:name="android.intent.action.VIEW"/>
  <category android:name="android.intent.category.DEFAULT"/>
  <category android:name="android.intent.category.BROWSABLE"/>
  <data android:scheme="namahastro" android:host="live"/>
</intent-filter>
```
- iOS: add the Associated Domain `applinks:YOUR_DOMAIN` and, in `Info.plist`, the URL scheme `namahastro`.
- In Flutter, handle the incoming link (for example with the `app_links` package) and route `/l/<id>` or `namahastro://live/<id>` to the Upcoming Lives screen for that live.

I can build the Flutter link handler once you send the user app's package name and router setup.

## Issue 5: pull-to-refresh coverage

Already had it: call summary, clients, earnings, gift-card earnings, schedule live, my rating, the four Pandit dashboard screens, pooja, profile, home, consultations.

Added: gallery, help, cabin, payouts. On cabin and payouts a pull refreshes from the server and discards unsaved typing. A failed refresh on payouts keeps what is on screen.

Left out on purpose:
- Forms and onboarding (login, verify, register*, edit-profile, kyc, feedback form, deactivate): refreshing would wipe what the user is typing.
- Real-time screens (chat, partner chat, call screens): already live via Firestore.
- Static screens (client detail, consultation details), `underReview` (polls every 10 seconds), `deactivated`, and `live/live.tsx` (not scroll based).

Tell me if you want any of these included anyway.

## What was and wasn't tested

- Every edited `.tsx` file was syntax-checked (it parses). None of the app was compiled or run on a device or emulator, because the Expo/React Native toolchain isn't available here.
- Issue 3 (keyboard) especially needs a check on a real Android and iPhone device. If the bar sits too high or low on some device, tell me the device and OS version.
- Backend: patch scripts were applied to a copy, are idempotent, and `--revert` works. The new tests fail without the patch and pass with it. The full backend suite passes except `crmPaymentLinks`, which fails on the original code too. Tests use in-memory stubs, not a real database or Firebase.

## Reminder

Rotate the Gemini API key that was pasted in chat and the Firebase service-account key you attached earlier. Keep both only in server env vars.
