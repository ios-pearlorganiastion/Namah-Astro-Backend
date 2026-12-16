# In-App Notifications (Notification Inbox) - Implementation Guide

Every push notification a user receives is also saved to a per-user inbox on the server. The app shows it on the Notifications screen with an unread badge on a bell icon.

## Why this design

Your push system already works, and the existing `Notification` collection is only the admin's send log (one row per broadcast, not per user). So there was nowhere to keep "what did this user receive". This adds that, with no changes to the places that send pushes:

- `utils/notificationService.js` (the single function every push goes through) now also saves the message to the inbox after a successful send. It only saves pushes that have a visible title and body, so silent data pushes (incoming call rings, etc.) are not listed.
- It finds the owner of the push by FCM token (User, Partner or Pandit), with a 10-minute in-memory cache. Saving is fire-and-forget: an inbox error can never break or delay a push.
- Admin broadcasts do not do that per-token lookup. After sending, the server writes one inbox row per recipient directly, in batches of 1000.
- Old rows are deleted automatically after 60 days (database TTL index).

## Files

### Backend (new)
- `models/Notification/InboxNotification.js`
- `services/inboxService.js`
- `controllers/Notification/inboxController.js`
- `routes/inbox/inboxRoutes.js`
- `scripts/apply-inbox-patch.js`
- `scripts/ensure-inbox-indexes.js`
- `tests/inbox.test.js`

### Backend (replaced file)
- `utils/notificationService.js` - same logic as before, plus the inbox save and an optional 4th argument `{ skipInbox: true }`. Existing calls with 3 arguments behave the same.

### Backend (patched by script)
- `app.js` - mounts `/api/inbox`
- `controllers/admin/adminNotificationController.js` - broadcasts skip per-token saving and store inbox rows for all recipients

### Flutter user app
New:
- `lib/features/notifications/controllers/inbox_badge_controller.dart`
- `lib/features/notifications/widgets/notification_bell.dart`
- `lib/features/notifications/widgets/notification_tile.dart`

Replaced:
- `lib/data/models/notification_model.dart`
- `lib/data/repositories/notification_repository.dart` (real API; the mock data is removed)
- `lib/features/notifications/controllers/notifications_controller.dart`
- `lib/features/notifications/screens/notifications_screen.dart`

Updated (small edits):
- `lib/data/services/notification_service.dart` - refreshes the badge when a push arrives in the foreground, and adds `openFromData` so tapping an inbox item opens the same screen the push would. This file already contains the `live_schedule` branch from the Scheduled Live update.
- `lib/features/home/screens/home_screen.dart` - the commented-out bell is replaced by the bell with a badge.

## Backend steps
1. Copy the files (replace `utils/notificationService.js`).
2. In the backend root: `node scripts/apply-inbox-patch.js --dry-run`, then `node scripts/apply-inbox-patch.js`. Backups use `.bak-inbox`; `--revert` undoes the patch (the replaced `notificationService.js` can be restored from your copy or git).
3. Run once: `node scripts/ensure-inbox-indexes.js`. It adds an index on `fcmToken` for the users, partners and pandits collections so the token lookup is fast. (Confirm those are your collection names.)
4. Test: `node --test tests/inbox.test.js` (6 tests).

## API (user, partner or pandit token; guests and admins get 403)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/inbox?limit=20&before=<cursor>` | newest first; returns `data`, `unreadCount`, `nextCursor` |
| GET | `/api/inbox/unread-count` | for the badge |
| POST | `/api/inbox/:id/read` | returns `unreadCount` |
| POST | `/api/inbox/read-all` | |
| DELETE | `/api/inbox/:id` | |
| DELETE | `/api/inbox` | clear all |

Each item: `_id, title, body, type, imageUrl, data, isRead, createdAt`. `data` is the same data map the push carried (for example `type`, `sessionId`, `astrologerId`), so taps can navigate exactly like a push tap.

## App behaviour
- Bell with a red badge on the home screen (99+ is capped). Hidden count for guests; tapping asks them to sign in, as before.
- The badge refreshes when the home screen opens (at most every 30 seconds), when a push arrives while the app is open, and when the Notifications screen closes.
- The screen groups items by Today, Yesterday and Earlier, shows an unread dot, loads more as you scroll, supports pull to refresh, swipe left to delete, and a menu with "Mark all as read" and "Clear all".
- Tapping an item marks it read and opens the related screen when the item has navigation data (chat, live, scheduled live).

## Test plan
1. Send a test push from the admin panel to a user. It appears in the app's Notifications screen with the badge incrementing.
2. Trigger a normal event (chat message, booking update, a live "going live" push). It appears too.
3. Receive an incoming call push. It does not appear in the list.
4. Mark one read, mark all read, swipe delete, clear all. The badge follows.
5. Open the app as a guest: no badge; tapping the bell shows the sign-in prompt.

## Limits and notes
- Only pushes sent after this goes live appear; there is no history for earlier ones.
- A user with no FCM token (notifications turned off) is not found by token, so personal pushes to them are not stored. Admin broadcasts are stored for all recipients of the chosen group, but the admin send still stops with "No FCM tokens found" if nobody in the group has a token.
- If one device token is shared by two accounts, the push is saved to the account that currently owns the token.
- A broadcast to a very large audience creates one row per recipient. They are removed automatically after 60 days.
- The partner and pandit apps can use the same endpoints later; their screens are not part of this change.
- The Flutter code was not compiled here and the backend was tested with in-memory fakes, not a real MongoDB or Firebase. Please run `flutter analyze` and try it with a real push.
