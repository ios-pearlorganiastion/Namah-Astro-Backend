# Admin: Chat User Profiles and Support Center

## What you get

1. **Chat user profile lookup.** In Chats, the inspector has "Client Profile" and "Astrologer Profile" buttons, plus a drawer showing the full profile of whoever is in the chat.
2. **Support Center.** Tickets and the dummy Complaints page are merged into one working page at `/support`. `/tickets` and `/complaints` redirect to it.
3. **New-ticket alerts.** The sidebar shows a pulsing red badge, a toast pops up on a new ticket, the browser tab title shows `(3) ...`, and new rows get a pink glow and a NEW tag. A soft sound plays (it can be muted).
4. **Users get notified.** When an admin replies or changes a ticket status, the user or partner gets a push notification, and it also lands in the in-app inbox.

## How the chat profile lookup works

Chats live in Firestore. The participant keys are a Firebase Auth uid (user) or a Mongo Partner `_id` (astrologer).
The backend resolves them like this: `firebaseUid` first, then `_id` if the key is a 24-hex id.

- Contact details (mobile and email) are **masked by default**. "Reveal" unmasks them and is written to the audit log (`AdminAuditLog`).
- Never returned: password, otp, fcmToken, bank or KYC documents.
- Older users without `firebaseUid` show **"Profile not linked"**, with the name and id from the chat. This is the likely cause of the "details not available" problem. Fix it by saving `firebaseUid` on login, and optionally backfilling it for existing users.

Endpoint: `GET /api/admin/chat-user/:id?role=user&reveal=1` (admin only).

## Backend install (`Support_Backend.zip`)

1. Copy the files in the zip into the backend, keeping the folder structure.
   - `models/Ticket/Ticket.js` is replaced. It adds `adminSeenAt`; nothing else changes.
   - `controllers/ticketController/ticketController.js` is replaced. All existing functions are unchanged, and it adds the summary, seen and notify behavior.
   - New: `models/Admin/AdminAuditLog.js`, `controllers/admin/chatUserController.js`, `routes/AdminRoutes/chatUserRoutes.js`.
2. From the backend root run `node apply-support-patch.js --dry-run`, then `node apply-support-patch.js`. It edits `app.js` (the `/api/admin/chat-user` mount) and `routes/ticketRoutes/ticketRoutes.js` (`GET /admin/summary`, `POST /admin/seen`). `--revert` restores the backups.
3. Restart the server.

New endpoints:

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/tickets/admin/summary` | `{new, open, urgent, latest[5]}` |
| POST | `/api/tickets/admin/seen` | body `{ids:[...]}`, or `{}` to mark all as seen |
| GET | `/api/admin/chat-user/:id` | profile lookup |

"New" means status Pending and not yet opened by an admin.
**On the first deploy, every old pending ticket counts as new.** Click "Mark all seen" once on the Support page.

## Admin install (`Support_Admin_Panel.zip`)

1. Unzip into the admin project root. Files go under `src/` and keep their structure.
   - New: `pages/Support/*`, `components/ChatUserDrawer/*`, `context/SupportAlertsContext.jsx` and `.css`, `api/Controller/chatUser.js`.
   - Replaced: `api/Controller/ticket.js` (the two old exports are kept, two are added) and `layouts/Mainlayout.jsx` (wraps the layout in the alerts provider).
2. From the admin project root run `node apply-admin-support-patch.js --dry-run`, then `node apply-admin-support-patch.js`. It patches `App.jsx` (the `/support` route and redirects), `Sidebar.jsx` (a single Support item with a badge) and `UserAstroChat.jsx` (profile buttons and drawer). It keeps CRLF line endings. `--revert` restores the backups.
3. The old `pages/Tickets` and `pages/Complaints` folders are no longer used. You can delete them later.

## Things to know

- **Not compiled in a real build.** The backend was tested with in-memory fakes (all pass). Admin files were only syntax-checked with esbuild, so please run `npm run dev` and click through the pages.
- **Alert delay.** Alerts poll every 30 seconds, and again when the tab becomes visible.
- **Sound.** Browsers allow sound only after the admin has clicked anywhere on the page once.
- **Firestore rules.** The admin panel reads chats directly from Firestore. Make sure the rules do not leave `conversations` open to everyone.
- **Privacy.** Viewing chats and profiles is sensitive. Keep it admin-only and mention it in your privacy policy. The audit log shows who looked at whom.
- **Complaints.** The old page was mock data with no backend. Users and partners already raise complaints through tickets (categories Payment, Consultation and so on), so they all appear in Support.
- **Security reminder.** If you haven't yet, revoke and rotate the Firebase service-account key you shared earlier, and keep it only in the `FIREBASE_SERVICE_ACCOUNT` env var.
