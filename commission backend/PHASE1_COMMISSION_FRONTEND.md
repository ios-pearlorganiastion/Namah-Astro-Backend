# Phase 1 Commission Engine & Earnings Ledger: Integration Guide

This guide explains how to operate and integrate the **Commission Engine & Earnings Ledger** (`/api/admin/commission-engine`) in your Admin Panel and safely roll it out from **`shadow`** mode to **`live`** mode.

---

## 1. Backend API Contract (`/api/admin/commission-engine`)

All endpoints require `Authorization: Bearer <adminToken>`.

| Method | Endpoint | Role | Purpose / Body |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/admin/commission-engine/rules` | `finance` / `super_admin` | Active rules (`?history=1` for all version history) |
| `POST` | `/api/admin/commission-engine/rules` | `finance` / `super_admin` | `{ percentage, serviceType?, partnerKind?, partnerId?, effectiveFrom?, note? }` |
| `PATCH` | `/api/admin/commission-engine/rules/:id/deactivate` | `finance` / `super_admin` | Deactivate a rule |
| `GET` | `/api/admin/commission-engine/preview` | `finance` / `super_admin` | `?gross=100&serviceType=chat&partnerId=` — preview exact split |
| `GET` | `/api/admin/commission-engine/mode` | `finance` / `super_admin` | Read current engine mode (`off \| shadow \| live`) |
| `PUT` | `/api/admin/commission-engine/mode` | `super_admin` only | `{ engineMode: "off"\|"shadow"\|"live", confirm: true }` (`confirm` required for `live`) |
| `GET` | `/api/admin/commission-engine/shadow-report` | `finance` / `super_admin` | `?days=7` — compare engine vs. actual payouts per service |
| `GET` | `/api/admin/commission-engine/ledger` | `finance` / `super_admin` | Filterable recent `EarningLedger` rows |

### Rule Priority Order (Most Specific Wins)
1. Specific `partnerId` + specific `serviceType`
2. Specific `partnerId` (all services)
3. `partnerKind` (`astrologer` / `guru`) + specific `serviceType`
4. `partnerKind` (all services)
5. Specific `serviceType` (`chat`, `call`, `video`, `live_gift`)
6. Global default (no partner, kind, or service filter)

---

## 2. Step-by-Step Admin Panel Integration (React)

### Step 1: Add Commission Engine API Client (`src/api/Controller/commissionEngine.js`)
Wrap the 8 endpoints above using your authenticated admin `api` instance.

### Step 2: Build the "Commission Rules" Screen
- Display active rules sorted by scope (Global → Service → Kind → Partner) with a toggle for **Show History** (`?history=1`).
- **Add / Replace Rule form:** `percentage`, optional `serviceType` (`chat`, `call`, `video`, `live_gift`), optional `partnerKind` (`astrologer`, `guru`), optional `partnerId`, optional `effectiveFrom`, and `note`.
- **Live Preview Calculator:** Call `GET /preview?gross=...&serviceType=...&partnerId=...` so admins can verify the exact admin share vs. astrologer net share before saving.
- **Deactivate button:** Call `PATCH /rules/:id/deactivate`.

### Step 3: Build the "Engine Mode & Shadow Report" Screen
- Show a clear status badge for `engineMode` (`OFF`, `SHADOW`, or `LIVE`) from `GET /mode`.
- Only allow `super_admin` to switch modes (`PUT /mode`); require a confirmation modal before sending `{ engineMode: "live", confirm: true }`.
- Display the `GET /shadow-report?days=7` table showing per-service **gross**, **actual payout**, **engine net payout**, **difference**, **missing rules count**, and **sessions without ledger rows**.

### Step 4: Build the "Earnings Ledger" Screen
- Display paginated rows from `GET /ledger` showing `sourceType`, `serviceType`, `grossAmount`, `commissionPct`, `adminAmount`, `partnerAmount`, `mode`, and `createdAt`, with filters for partner and service.

---

## 3. Safe Rollout Steps (Do in Order)

1. **Keep `shadow` mode active** (the default on deploy — wallets are paid exactly as before).
2. **Seed initial rules:**
   - Global default (e.g., 20%): `node scripts/seed-commission-rules.js --global 20`
   - Optional legacy import: `node scripts/seed-commission-rules.js --import-legacy`
3. **Optional history backfill:**
   - `node scripts/backfill-earning-ledger.js --dry-run`
   - `node scripts/backfill-earning-ledger.js`
4. **Verify for ~1 week** using `GET /api/admin/commission-engine/shadow-report?days=7`:
   - Confirm `"earnings without rule"` is `0`.
   - Confirm `"completed without ledger"` is `0`.
5. **Switch to `live` mode** only when ready (Super Admin):
   - `PUT /api/admin/commission-engine/mode` with `{ "engineMode": "live", "confirm": true }`.
   - To roll back anytime: `PUT /mode` with `{ "engineMode": "shadow" }`.

---

## 4. Verification Checklist
- [ ] `finance` and `super_admin` can read rules, preview splits, shadow report, and ledger; `support` admins receive `403`.
- [ ] Only `super_admin` can call `PUT /api/admin/commission-engine/mode`.
- [ ] Switching to `live` without `confirm: true` is rejected.
- [ ] In `shadow` mode, chat/call/video/gift payouts remain identical to before while `EarningLedger` rows are recorded.
- [ ] Re-sending a duplicate webhook in `live` mode does not double-pay the partner.
