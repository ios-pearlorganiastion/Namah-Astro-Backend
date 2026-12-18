# Admin Chat User Profiles & Support Center: Frontend Integration Guide

This guide explains how to integrate the **Admin Chat User Profile Lookup** and **Support Center (New-Ticket Alerts)** APIs into the React Admin Panel.

---

## 1. Backend API Contract (Admin Token Required)

All endpoints require `Authorization: Bearer <adminToken>` (`verifyToken, isAdmin`).

| Method | Endpoint | Query / Body | Response | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/admin/chat-user/:id` | `?role=user\|partner\|pandit&reveal=1` | `{ success, data: { linked, role, profile, ... } }` | Resolve Firestore chat participant (`firebaseUid` or 24-hex `_id`) |
| `GET` | `/api/tickets/admin/summary` | - | `{ success, data: { new, open, urgent, latest } }` | Get counts (`new` = Pending & unseen) + latest 5 unseen tickets |
| `POST` | `/api/tickets/admin/seen` | `{ ids: ["..."] }` or `{}` | `{ success, modifiedCount }` | Mark specific or all Pending tickets as seen by admin |
| `PUT` | `/api/tickets/admin/update/:id` | `{ status, adminResponse }` | `{ success, data }` | Existing ticket update (now also sends push + in-app inbox notification) |

---

## 2. Part A: Chat User Profile Drawer (React Admin)

### Step 1: Add API Helper (`src/api/Controller/chatUser.js`)
```js
export const fetchChatUserProfile = async (api, id, { role, reveal = false } = {}) => {
  const params = new URLSearchParams();
  if (role) params.set('role', role);
  if (reveal) params.set('reveal', '1');
  const query = params.toString();
  const { data } = await api.get(`/api/admin/chat-user/${encodeURIComponent(id)}${query ? `?${query}` : ''}`);
  return data;
};
```

### Step 2: Add "Client Profile" & "Astrologer Profile" Buttons (`UserAstroChat.jsx`)
1. In the chat inspector header, add **Client Profile** (`role: 'user'`) and **Astrologer Profile** (`role: 'partner'`) buttons using the participant IDs from the Firestore `conversations` document.
2. When clicked, open a **ChatUserDrawer** component and call `fetchChatUserProfile(api, participantId, { role })`.

### Step 3: Render Masked Contact Info + "Reveal" Button (`ChatUserDrawer`)
1. By default, the backend returns **masked** `mobile` (e.g. `98******12`) and `email` (e.g. `a***@domain.com`), and never returns `password`, `otp`, `fcmToken`, bank, or KYC documents.
2. Add a **"Reveal"** button in the drawer:
   - Clicking **Reveal** re-fetches with `{ role, reveal: true }` (`?reveal=1`).
   - The backend unmasks contact details and automatically logs the access in `AdminAuditLog`.
3. If `linked === false` (older users without `firebaseUid`), display **"Profile not linked"** along with the fallback name and ID from the chat.

---

## 3. Part B: Support Center & New-Ticket Alerts (React Admin)

### Step 1: Add Summary & Seen API Helpers (`src/api/Controller/ticket.js`)
```js
export const getTicketSummaryAdmin = (api) => api.get('/api/tickets/admin/summary').then((r) => r.data);
export const markTicketsSeenAdmin = (api, ids) =>
  api.post('/api/tickets/admin/seen', ids ? { ids } : {}).then((r) => r.data);
```

### Step 2: Create `SupportAlertsContext` (`src/context/SupportAlertsContext.jsx`)
1. Wrap `Mainlayout.jsx` in `<SupportAlertsProvider>` when an admin is logged in.
2. Poll `getTicketSummaryAdmin()` every **30 seconds**, and also refresh immediately when `document.visibilityState === 'visible'`.
3. Expose `{ summary, markSeen, muted, toggleMute }`:
   - **Sidebar Badge:** Show a pulsing red badge with `summary.new` on the **Support** menu item.
   - **Browser Tab Title:** Prefix `(${summary.new}) ` to `document.title` when `summary.new > 0`.
   - **Toast & Sound:** When `summary.new` increases compared to the previous poll, show a toast notification and play a soft alert sound (unless `muted === true`).

### Step 3: Merge Tickets & Complaints into `/support` (`src/pages/Support/*`)
1. Route `/support` to the unified Support Center page and redirect `/tickets` and `/complaints` to `/support` in `App.jsx`.
2. Highlight rows where `adminSeenAt == null` and `status === 'Pending'` with a **NEW** tag.
3. Add a **"Mark all seen"** button calling `markTicketsSeenAdmin(api)` (with `{}`), and call `markTicketsSeenAdmin(api, [ticket._id])` when an admin opens a ticket detail.
   - *Note:* On first deploy, existing Pending tickets will count as new until the admin clicks **"Mark all seen"** once.

---

## 4. Verification Checklist
- [ ] Opening a chat in Admin Panel and clicking **Client Profile** / **Astrologer Profile** loads the drawer with masked `mobile` and `email`.
- [ ] Clicking **Reveal** unmasks contact details and creates an `AdminAuditLog` entry.
- [ ] Creating a new user/partner ticket updates the Support sidebar badge, browser tab title, and toast alert within 30 seconds.
- [ ] Opening a ticket or clicking **Mark all seen** calls `POST /api/tickets/admin/seen` and clears the `new` count.
- [ ] Updating a ticket via `PUT /api/tickets/admin/update/:id` sends a push notification and stores an item in the user/partner's `/api/inbox`.
