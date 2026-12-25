# Phase 2 - Commission settings page and partner net earnings

Depends on Phase 0 and Phase 1 being installed.

## What is in this phase
1. **Backend** - partner earnings screens (summary, graph, history, detail) subtract live commission and return `grossAmount`, `commissionPercent`, `commissionAmount`. In `off` or `shadow` mode nothing changes.
2. **Admin panel** - `/partner/commission` now opens the new Commission Settings page (engine mode, default rates, overrides by role or one partner, what-if calculator, history). The old page file stays in the project, unused.
3. **Partner app** - earnings list and detail show the net amount plus "after X% commission".

## Install
Backend (project root):
```
node scripts/apply-phase2-earnings-patch.js --dry-run
node scripts/apply-phase2-earnings-patch.js
node --test tests/*.test.js
```
Admin (project root):
```
node apply-admin-commission-patch.cjs src --dry-run
node apply-admin-commission-patch.cjs src
```
Partner app (project root of the Expo app, the folder that contains `app/`):
```
node apply-phase2-rn-earnings.cjs . --dry-run
node apply-phase2-rn-earnings.cjs .
```
Every script keeps a `.bak-phase2` copy and supports `--revert`. Re-running is safe.

## Safe rollout
1. Install all three. Mode stays **shadow**, so nothing changes for partners.
2. In Commission Settings set the default rates (for example Chat 20%). Check the shadow summary on the same page.
3. After about a week, a Super Admin switches to **Live** (type GO LIVE). From then, new sessions pay partners the net amount and the partner app shows it.
4. Old sessions and current wallet balances are untouched.

## Roles
Super Admin and Finance can open the page and edit rates. Only Super Admin can change the mode.

## Honest verification status
- Backend: 61 tests, 60 pass. The one failure (`crmPaymentLinks`) fails on the original code too. The 4 new tests use in-memory stubs, not a real MongoDB.
- Admin page and partner app screen: syntax-checked only. They were **not** compiled with Vite or Expo and not viewed in a browser or phone. Please run them and tell me anything that looks off.
- Patch scripts: dry-run, apply, re-run and revert checked (reverts were byte-identical).
- The partner app note is "after X% commission" under the net amount, and in the detail view "Rs billed - Rs commission (X%)".

## Not in this phase
Earnings dashboard (Phase 3) and monthly payouts (Phase 4).

## Reminder
Please revoke and rotate the Gemini API key you pasted in chat and the Firebase service-account key. Keep them only in server environment variables.
