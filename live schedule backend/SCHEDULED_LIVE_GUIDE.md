# Scheduled Live - Implementation Guide

Partners (astrologers and gurus) can schedule a live for a date and time, share a link on social media, and users can set a reminder and join when it starts. The existing instant live (Agora) is unchanged.

## How it works

1. Partner opens **Live > SCHEDULE A LIVE**, enters topic, category, description, date/time, duration. The backend stores a `ScheduledLive`.
2. The partner gets a share link (`https://<backend>/l/<id>`). It opens a small public page with title, host, time and store buttons (Open Graph tags give a nice preview on WhatsApp, Instagram, X).
3. Users see **Upcoming Lives** on the Live screen (and "See all"). They tap **Remind me** (guests are asked to sign in) or **Share**.
4. 15 minutes before the start, every user with a reminder gets a push (`type: live_schedule`, `event: reminder`).
5. From 15 minutes before the start time, the partner taps **Start live**. The app opens the existing live screen with topic and category prefilled, starts the normal Agora session, then links that session to the schedule. Subscribers get "is live now", and the card shows **Join live**.
6. When the partner ends the live, the schedule closes. A schedule not started within 30 minutes of its time becomes `missed` and disappears from user lists.

No existing endpoint or model was changed. `/api/agora/*` stays as it is.

## Files

### Backend (new)
- `models/Agora/ScheduledLive.js`
- `controllers/agora/liveScheduleController.js`
- `controllers/agora/liveSharePage.js`
- `routes/agora/liveScheduleRoutes.js`
- `services/liveScheduleService.js`
- `services/liveScheduleJob.js`
- `scripts/apply-live-schedule-patch.js`
- `tests/liveSchedule.test.js`

### Backend (patched by script, `app.js` only)
Adds the mounts and starts the reminder job right after the `/api/guest` mount.

### Flutter user app
New:
- `lib/data/models/scheduled_live_model.dart`
- `lib/features/live/schedule/repository/live_schedule_repository.dart`
- `lib/features/live/schedule/controllers/upcoming_lives_controller.dart`
- `lib/features/live/schedule/widgets/upcoming_live_card.dart`
- `lib/features/live/schedule/widgets/upcoming_lives_section.dart`
- `lib/features/live/schedule/screens/upcoming_lives_screen.dart`

Updated (small additive edits, CRLF kept):
- `lib/core/routes/app_routes.dart` (adds `upcomingLives`)
- `lib/core/routes/app_pages.dart` (adds the page)
- `lib/features/live/screens/live_list_screen.dart` (adds the Upcoming section under the category chips)
- `lib/data/services/notification_service.dart` (adds the `live_schedule` tap branch)

### Partner app
New:
- `services/Apis/liveScheduleApi.ts`
- `app/Screens/live/schedule-live.tsx`

Updated:
- `app/Screens/live/live.tsx` (adds the SCHEDULE A LIVE button)
- `app/Screens/live/active-live.tsx` (prefills topic/category from the schedule, links the session on start, closes the schedule on end; behaves exactly as before when opened without params)

The pandit/pooja flows are untouched.

## Backend steps

1. Copy the backend files into the project (same folders).
2. Run from the backend root:
   ```
   node scripts/apply-live-schedule-patch.js --dry-run
   node scripts/apply-live-schedule-patch.js
   ```
   Backup is `app.js.bak-livesched`. Undo with `--revert`. Running it twice is safe.
3. Optional env vars:
   - `PUBLIC_WEB_URL` - public base URL used in share links (defaults to the request host).
   - `PLAY_STORE_URL`, `APP_STORE_URL` - https links shown as buttons on the share page.
4. Deploy. No new npm packages are needed.
5. Test: `node --test tests/liveSchedule.test.js` (10 tests).

## API

Partner (token of role `partner`), base `/api/partner/live-schedule`:

| Method | Path | Purpose |
|---|---|---|
| POST | `/` | Create. Body `topic`, `scheduledAt` (ISO), optional `category`, `description`, `durationMins` (15-240) |
| GET | `/mine` | My schedules (+ `serverTime`) |
| PATCH | `/:id` | Edit/reschedule while `scheduled` |
| DELETE | `/:id` | Cancel (notifies subscribers) |
| POST | `/:id/start` | Body `{sessionId}` from `/api/agora/start`; allowed from 15 min before |
| POST | `/:id/end` | Close after the live ends |

User (user or guest token), base `/api/user/live-schedule`:

| Method | Path | Purpose |
|---|---|---|
| GET | `/?category=&limit=` | Upcoming and live-now list |
| GET | `/:id` | One schedule |
| POST | `/:id/remind` | Set reminder (users only; guests get 403 `GUEST_NOT_ALLOWED`) |
| DELETE | `/:id/remind` | Remove reminder |

Public: `GET /l/:id` share page.

Rules enforced on the server: partner must be Approved and active; start at least 10 minutes ahead and within 30 days; max 10 upcoming per partner; no overlapping times; only the owner can change or start a schedule; the linked session must belong to that partner and be active; text is cleaned and the share page escapes everything and sends a strict CSP.

## Flutter steps
1. Copy the files. `flutter pub get` is not needed (`share_plus` is already there).
2. `flutter analyze`.
3. Push tap handling needs the backend to send `data.type = live_schedule`, which it does.

## Partner app steps
1. Copy the files. `@react-native-community/datetimepicker` is already installed.
2. `liveScheduleApi.ts` is self-contained: it reads the `token` stored at login and uses `EXPO_PUBLIC_API_URL` (falls back to `https://namah-astro-backend.onrender.com`). If your other services use a shared axios instance, you can switch the `request` function to it.
3. Restart Expo with a cache clear (`npx expo start -c`) so the new route is picked up.

## Test plan
1. Partner (approved): Live > Schedule a live, time 20 minutes ahead. It appears in "Your scheduled lives".
2. User app: Live tab shows Upcoming Lives; tap Remind me. As a guest, the sign-in sheet appears.
3. Share from either app; open the link in a browser.
4. At 15 min before: the reminder push arrives. Partner taps Start live, confirms the setup sheet; the user card turns to Join live, and a "live now" push arrives.
5. End the live; the card disappears from the user list.
6. Edit time (subscribers get "rescheduled"), then Cancel (subscribers get "cancelled").

## Limits and notes
- Reminders are sent by a timer inside the backend process (checked every minute). If your Render instance sleeps (free plan), reminders can be late or missed; use a paid always-on instance or an external uptime ping. Several instances are safe, each reminder is claimed once.
- Pushes go only to users who tapped Remind me. There is no follower system yet, so there is no broadcast on creation.
- Share links open a web page. Opening the app directly from the link needs deep links (Android App Links / iOS Universal Links), which are not part of this change.
- Starting early is limited to 15 minutes. The partner app disables the button before that, and the server enforces it.
- Flutter and React Native code could not be compiled here (no SDKs). The backend is tested with in-memory fakes, not a real MongoDB. Please run `flutter analyze` and a test on a device.

## Security note
A Firebase service-account JSON file was attached in the chat. I did not open or use it. Treat that key as exposed: revoke it in Firebase / Google Cloud console, create a new one, and keep it only in the `FIREBASE_SERVICE_ACCOUNT` environment variable on the server.
