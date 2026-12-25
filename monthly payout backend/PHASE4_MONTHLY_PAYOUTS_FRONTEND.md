# Phase 4 Monthly Partner Payouts: Frontend Integration Guide

This guide explains how to integrate the **Monthly Partner Payouts** workflow in the **React Admin Panel** (`/api/admin/payouts`) and **React Native Partner App** (`/api/partner/payouts`).

---

## 1. Backend API Contract

### Admin Endpoints (`/api/admin/payouts`, `finance` or `super_admin` token)
| Method | Endpoint | Role | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/admin/payouts/overview` | `finance` / `super_admin` | Dashboard summary + encryption-key warning flag |
| `GET` | `/api/admin/payouts/settings` | `finance` / `super_admin` | Read min payout, payout day, TDS %, threshold, maker-checker |
| `PUT` | `/api/admin/payouts/settings` | `super_admin` only | Update payout & TDS settings (logged in `AdminAuditLog`) |
| `GET` | `/api/admin/payouts/runs` | `finance` / `super_admin` | List all payout runs |
| `POST` | `/api/admin/payouts/runs` | `finance` / `super_admin` | Create draft run `{ period: "YYYY-MM" }` (moves no money) |
| `GET` | `/api/admin/payouts/runs/:id` | `finance` / `super_admin` | Run totals + line items (masked bank account, PAN status, TDS) |
| `PATCH` | `/api/admin/payouts/runs/:id/items/:itemId` | `finance` / `super_admin` | Include/exclude a payout line before approval |
| `POST` | `/api/admin/payouts/runs/:id/approve` | `finance` / `super_admin` | Approve & atomically debit partner wallets (maker ≠ checker by default) |
| `POST` | `/api/admin/payouts/runs/:id/cancel` | `finance` / `super_admin` | Cancel draft (or reverse approved unpaid run) |
| `GET` | `/api/admin/payouts/runs/:id/export.csv` | `finance` / `super_admin` | Download decrypted bank bulk-transfer CSV |
| `POST` | `/api/admin/payouts/runs/:id/results` | `finance` / `super_admin` | Record UTRs (`paid` or `failed`; failed refunds partner wallet) |
| `GET` / `PUT` | `/api/admin/payouts/tax/:partnerId` | `finance` / `super_admin` | View or save partner PAN (encrypted) |

### Partner Endpoint (`/api/partner/payouts`, `partner` token)
- `GET /api/partner/payouts` — Returns wallet balance, minimum payout threshold, next payout date, and payout history (`processing`, `paid` with UTR, `failed`/returned).

---

## 2. React Admin Panel — Step by Step

### Step 1: Overview & Settings Screen
1. Call `GET /api/admin/payouts/overview`. If `PAYOUT_ENCRYPTION_KEY` is missing on the server, show a warning banner and disable **New payout run**.
2. In **Settings**, allow `super_admin` to update `minPayout`, `payoutDay` (1–28), `tdsWithPanPercent`, `tdsWithoutPanPercent`, `tdsAnnualThreshold`, `holdWithoutPan`, and `requireSecondApprover` (`PUT /settings`).

### Step 2: Create & Review Draft Run
1. Click **New payout run**, select month (`YYYY-MM`), and call `POST /runs`.
2. Open the run detail (`GET /runs/:id`) showing each partner's wallet amount, TDS withheld, net transfer amount, masked bank account, PAN status, and status (`ready`, `on_hold`, `excluded`).
3. Provide **Exclude / Include** toggle (`PATCH /runs/:id/items/:itemId`) and **Add PAN** modal (`PUT /tax/:partnerId`).

### Step 3: Approve (Maker-Checker)
- Show the **Approve Run** button calling `POST /runs/:id/approve`.
- If `requireSecondApprover` is on and the current admin created the run, disable Approve (or show `"A second admin must approve this run"`).

### Step 4: Export Bank CSV & Record Results
1. After approval, click **Download Bank CSV** (`GET /runs/:id/export.csv` with `responseType: 'blob'`).
2. After uploading the CSV to the bank portal, let admins record results (`POST /runs/:id/results`) either line-by-line or by parsing a bank CSV (`reference, utr, status, reason`).
3. Failed rows automatically refund the partner wallet and notify the partner; once every row is `paid` or `failed`, the run closes.

---

## 3. React Native Partner App — Step by Step
1. Call `GET /api/partner/payouts` with the partner's Bearer token.
2. Show a top summary card with **Current Wallet Balance**, **Minimum Payout**, and **Next Payout Date**.
3. Render the payout history list showing **Period**, **Gross / TDS / Net**, **Status** (`processing`, `paid`, `failed`), and **UTR** when paid.

---

## 4. Verification Checklist
- [ ] `PAYOUT_ENCRYPTION_KEY` (32-byte hex) is set in `.env` / Render Environment before creating runs.
- [ ] TDS rates and annual threshold are confirmed with your CA in **Settings**.
- [ ] Creating a draft moves ₹0; approving debits wallets atomically once.
- [ ] Maker cannot approve their own run when `requireSecondApprover` is enabled.
- [ ] Recording a `failed` result refunds the partner wallet; recording `paid` stores the UTR and notifies the partner.
- [ ] `GET /api/partner/payouts` returns only the logged-in partner's payouts.
