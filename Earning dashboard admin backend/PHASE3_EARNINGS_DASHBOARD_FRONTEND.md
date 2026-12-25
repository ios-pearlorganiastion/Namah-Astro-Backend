# Phase 3 Admin Earnings Dashboard: Frontend Integration Guide

This guide explains how to build and integrate the **Admin Earnings Dashboard** (`/api/admin/earnings`) in your React Admin Panel. All endpoints are **read-only** and restricted to **`finance`** and **`super_admin`** roles (`support` receives `403`).

---

## 1. Backend API Contract (`/api/admin/earnings`)

All endpoints accept `Authorization: Bearer <adminToken>` and common filter query parameters:
- `period`: `today`, `yesterday`, `last_7_days`, `last_30_days`, `this_week` (Mon start), `this_month`, `last_month`, `this_quarter`, `this_fy` (Apr–Mar), `last_fy`, `this_year`, or `custom` (with `from=YYYY-MM-DD&to=YYYY-MM-DD`, max 731 days).
- `serviceType` (optional): `chat`, `call`, `video`, `live_gift`.
- `partnerKind` (optional): `astrologer`, `guru`.
- All dates and chart buckets use **IST (`Asia/Kolkata`)**.

| Method | Endpoint | Extra Query Params | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/admin/earnings/summary` | `compare=1` | 7 KPI summary cards + optional previous-period deltas |
| `GET` | `/api/admin/earnings/timeseries` | - | Revenue over time (auto-grouped by day/week/month, gaps filled) |
| `GET` | `/api/admin/earnings/by-service` | - | Billed, commission, partner share & count for all 4 services |
| `GET` | `/api/admin/earnings/by-partner` | `page`, `limit`, `sort`, `dir` | Sortable, paginated partner leaderboard |
| `GET` | `/api/admin/earnings/partner/:id` | - | Side-drawer detail: cards, trend, service split & latest 20 entries |
| `GET` | `/api/admin/earnings/export.csv` | `type=partners\|ledger` | Formula-safe CSV download (up to 50,000 rows) |

---

## 2. Step-by-Step React Admin Panel Integration

### Step 1: Install Recharts & Restrict Route/Sidebar
1. Install `recharts@2.15.0` in the admin panel (`npm install recharts@2.15.0`).
2. Add an **Earnings** sidebar item visible only to `adminRole === 'super_admin' || adminRole === 'finance'`.

### Step 2: Top Filter Bar & Compare Toggle
- Add a **Period selector** (Today through Last FY + Custom date range picker).
- Add **Service filter** (`All`, `Chat`, `Voice Call`, `Video Call`, `Live Gifts`) and **Role filter** (`All`, `Astrologer`, `Guru`).
- Add a **"Compare with previous period"** toggle that passes `compare=1` to `/summary`.
- When any filter changes, re-fetch `/summary`, `/timeseries`, `/by-service`, and `/by-partner` in parallel.

### Step 3: Summary Cards & Shadow Mode Banner
- Render the 7 KPI cards from `/summary` (showing % delta badges when `compare=1`).
- If `shadowCount > 0` (Commission Engine still in `shadow` mode), display a clear yellow banner explaining that commission values are calculated previews and **not yet deducted** from partner wallets.

### Step 4: Charts (Recharts)
- **Revenue over time** (`AreaChart` / `LineChart`): bind to `/timeseries`.
- **Billed by service** (`PieChart` donut): bind to `/by-service`.
- **Top 10 partners** (`BarChart`): bind to top 10 rows of `/by-partner`. Clicking any bar opens the partner side drawer.

### Step 5: Partner Leaderboard & Side Drawer
- Render `/by-partner` as a sortable, paginated table.
- Clicking a row (or a Top 10 bar) calls `GET /api/admin/earnings/partner/:id` with the active filters and opens a side drawer showing that partner's KPI cards, trend chart, service breakdown, and latest 20 ledger entries.

### Step 6: CSV Export Buttons
- **Export Partners CSV:** download `/api/admin/earnings/export.csv?...&type=partners`.
- **Export Ledger CSV:** download `/api/admin/earnings/export.csv?...&type=ledger`.
- Pass the Bearer token via `fetch`/`axios` (`responseType: 'blob'`) and trigger a browser download (do not open a bare URL without the auth header).

---

## 3. Verification Checklist
- [ ] `finance` and `super_admin` can load the Earnings page; `support` admins get `403` and do not see the menu item.
- [ ] Switching periods (including Custom range) updates cards, charts, and table in sync.
- [ ] Shadow mode banner appears when shadow ledger rows exist.
- [ ] Clicking a partner row or bar opens the side drawer with matching totals and latest 20 entries.
- [ ] Both CSV exports download cleanly with proper headers.
- [ ] Remember: historical sessions before Phase 1 only appear if `scripts/backfill-earning-ledger.js` has been run.
