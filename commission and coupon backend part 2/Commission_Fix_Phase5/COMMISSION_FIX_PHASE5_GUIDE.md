# Commission Fix (Phase 5) — Integration & Testing Guide

## 1. Overview
Phase 5 fixes the three gaps where commission rules were not being applied or displayed correctly:

1. **Wallet Chat End (`POST /api/wallet/end-chat`)** now settles through the commission engine (`settleService`), crediting the partner only the **net** amount and saving `partnerAmount`, `commissionAmount`, and `commissionPercent` on the `ChatSession`.
2. **Admin Wallet Credit** — In `live` mode, the admin's commission share is added once per session to the oldest `role: "admin"` user's `walletBalance` and marked `adminCredited: true` on `EarningLedger`.
3. **Partner Earnings APIs** — Chat rows in summary, analytics graph, history list, and detail now return the **net** amount and include `grossAmount`, `commissionPercent`, and `commissionAmount` when commission is greater than zero.

> **Important:** Old chats and historical wallet balances are untouched. Only sessions completed **after** Phase 5 is deployed use the new split.

---

## 2. Backend Prerequisites (Checklist)
Before testing in Postman or Flutter:

1. **Admin Commission Mode must be `live`** (in `shadow` mode partners still receive 100%).
   - Check: `GET /api/admin/commission-engine/mode`
   - Update (Super Admin only): `PUT /api/admin/commission-engine/mode` with `{ "engineMode": "live", "confirm": true }`
     - Returns `400` if `confirm: true` is missing when switching to `"live"`.
     - Returns `409` if `COMMISSION_ENGINE_MODE` is set in the server `.env` (env overrides the panel).
2. **Ensure `COMMISSION_ENGINE_MODE` is NOT overriding the dashboard** in Render/server `.env` (if set to `shadow` or `off`, it overrides the Admin Panel).
3. **Create an active rule** (for example, global or `serviceType: "chat"` with `percentage: 50`).
4. **Run the diagnostic script** against your database after deploy:
   ```powershell
   node scripts/commission-doctor.js
   ```
   Verify all paths show patched, mode is `live`, active rules are listed, and an admin user exists to receive the commission.

---

## 3. Rule Priority Order
When settling a session, the most specific active rule wins:

1. Partner + Service
2. Partner (all services)
3. Partner Kind + Service
4. Partner Kind (all services)
5. Service (all partners)
6. Global default (everyone)

If **no active rule** matches in `live` mode, the engine fails safe at `0%` commission and flags the ledger row with `ruleMissing: true`.

---

## 4. API Changes & Frontend Integration

### A. User Wallet Chat End
`POST /api/wallet/end-chat` (Auth: User Bearer Token)
- Request body: unchanged (same `chatId` / session payload your app already sends).
- Behavior in `live` mode (example: 2 min @ ₹10/min = ₹20 gross, 50% rule):
  - User `walletBalance` decreases by `₹20`.
  - Partner `walletBalance` increases by `₹10` (net).
  - Admin user `walletBalance` increases by `₹10` (commission).
  - `ChatSession` stores `totalAmount: 20`, `partnerAmount: 10`, `commissionAmount: 10`, `commissionPercent: 50`.
  - `EarningLedger` stores `sourceType: "chat_session"`, `adminCredited: true`.

### B. Exotel Call Webhook (Double-Credit Guard)
- No frontend change needed.
- Internally passes `creditAdmin: false` to `settleService()` so the admin is not credited twice.

### C. Partner Earnings Screens (App Changes)
All endpoints under `/api/partner/earnings` (Auth: Partner Bearer Token):
- `GET /api/partner/earnings/summary`
- `GET /api/partner/earnings/analytics`
- `GET /api/partner/earnings/calls`
- `GET /api/partner/earnings/calls/:sessionId`

For chat sessions settled with commission > 0, each item now returns:
```json
{
  "earnedAmount": 10,
  "grossAmount": 20,
  "commissionPercent": 50,
  "commissionAmount": 10,
  "status": "completed"
}
```
- **UI recommendation:** Display `earnedAmount` as the primary earning value. When `commissionAmount > 0`, show a subtle subtitle such as:
  `Gross ₹20 • After 50% commission (₹10)`.
- For older chats (or `shadow` / `0%` chats), `grossAmount`, `commissionPercent`, and `commissionAmount` are omitted, so keep them optional/nullable in your Flutter model.

### D. Admin Commission Engine Endpoints
All endpoints under `/api/admin/commission-engine`:
- `GET /mode` (Finance / Admin) — view current engine mode.
- `PUT /mode` (Super Admin only) — switch between `shadow`, `live`, `off` with `{ "engineMode": "live", "confirm": true }` (returns `409` if `COMMISSION_ENGINE_MODE` is set in `.env`).
- `GET /rules` (Finance / Admin) — list rules.
- `POST /rules` (Finance / Admin) — create/save a rule.
- `PATCH /rules/:id/deactivate` (Finance / Admin) — deactivate a rule.
- `GET /preview?partnerId=&serviceType=&gross=` (Finance / Admin) — preview split without writing.
- `GET /ledger?limit=20` (Finance / Admin) — inspect settled ledger rows including `sourceType: "chat_session"` and `adminCredited`.

---

## 5. Quick End-to-End Verification Steps (Postman)
1. Import `commission_fix_phase5_postman_collection.json`.
2. Set collection variables:
   - `baseUrl` (e.g. `https://namah-astro-backend.onrender.com` or `http://localhost:5000`)
   - `adminToken`, `superAdminToken`, `userToken`, `partnerToken`
   - `partnerId`, `chatId`, `sessionId`, `ruleId`
3. Run **Admin → Get Mode** (confirm `live`).
4. Run **Admin → Create Rule** (e.g., `serviceType: "chat"`, `percentage: 50`) or **Preview Split**.
5. Run **User → End Chat** with a real active `chatId`.
6. Run **Admin → Get Ledger** and confirm `sourceType: "chat_session"`, `mode: "live"`, `adminCredited: true`.
7. Run **Partner → Earnings Summary** and **Call/Chat List** to confirm `earnedAmount` reflects the net amount.

---

## 6. Rollback
If you ever need to revert the Phase 5 patches:
```powershell
node scripts/apply-phase5-commission-fix.js --revert
```
Backups for replaced files are also preserved with the `.bak-phase5` extension.
