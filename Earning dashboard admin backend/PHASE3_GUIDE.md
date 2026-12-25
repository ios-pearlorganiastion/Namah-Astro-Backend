# Phase 3 - Admin earnings dashboard

Depends on Phase 0, 1 and 2. Read-only: it never changes money or any existing data.

## What you get
Admin sidebar item **Earnings** (Super Admin and Finance only) with:
- Periods: Today, Yesterday, Last 7 / 30 days, This week (Mon start), This month, Last month, This quarter, This / Last financial year (Apr-Mar), This calendar year, Custom range (max 731 days).
- Filters: service (chat, voice, video, live gifts) and partner role (astrologer, guru).
- "Compare with previous period" shows the change on the money and session cards.
- Seven summary cards, revenue-over-time chart (days, weeks or months chosen automatically), billed-by-service donut, top 10 partners bar chart, service breakdown, sortable and paged partner leaderboard.
- Click a partner (table row, or a bar in the top 10 chart) to open a side drawer with that partner's cards, trend, services and latest 20 entries.
- CSV export: partner summary, or every ledger entry (up to 50,000 rows). Names starting with `=`, `+`, `-` or `@` are neutralised so Excel cannot run them as formulas.

All days and months follow **Indian time**, so late-night sessions land on the right day.

## Install
Backend (project root, after copying the zip contents in):
```
node scripts/apply-phase3-earnings-patch.js --dry-run
node scripts/apply-phase3-earnings-patch.js
node --test tests/*.test.js
```
This only adds one line to `app.js`: `/api/admin/earnings`.

Admin panel (project root):
```
npm install recharts@2.15.0
node apply-admin-earnings-patch.cjs src --dry-run
node apply-admin-earnings-patch.cjs src
```
Recharts is the one new dependency. Both patch scripts keep `.bak-phase3` copies and support `--revert`; re-running is safe.

## Important to understand
- The numbers come from the commission ledger (Phase 1). Only sessions settled **after** Phase 1 was installed appear. Older sessions are not included unless you run `scripts/backfill-earning-ledger.js` (use `--dry-run` first).
- In **shadow** mode the commission is calculated but not deducted from partners. The page shows a yellow note with the count, so nobody mistakes it for money already taken.
- "Partner share" is what the engine calculates for the partner. Until you go live this can differ from what partners were actually credited.
- Not covered by the ledger: payments that come through the CRM integration.

## Verification
- Backend: 77 tests, 76 pass; the one failure (`crmPaymentLinks`) fails on your original code too. 16 new tests cover Indian-time day boundaries, financial-year and week logic, totals and compare maths, gap filling, rolling days into weeks, sort whitelisting (no query injection), CSV escaping, and that every route needs the finance role. I broke the code on purpose in three places and the tests caught each.
- Tests use in-memory stand-ins, not a real MongoDB. The `$dateToString` Asia/Kolkata grouping and the `$facet` pagination have **not** run on a real database. Please check the first numbers against a few sessions you know.
- The page was rendered in a real browser (Chromium) with sample data and screenshots checked: cards, charts, leaderboard, and the partner drawer all draw, with no console errors. It was not run inside your actual admin project or against your real API.

## Next
Phase 4: monthly payouts (payout runs, approval by a second admin, bank CSV export and UTR upload, minimum amount and payout date set in admin, TDS and PAN).

## Reminder
Please revoke and rotate the Gemini API key pasted in chat earlier and the Firebase service-account key, and keep them only in server environment variables.
