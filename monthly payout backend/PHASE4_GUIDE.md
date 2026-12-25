# Phase 4 - Monthly partner payouts

Depends on Phases 0 to 3. Phase 4 is the first phase that moves money, so please read "Before you use it for real".

## How a payout works
1. **Create a draft** (Admin > Payouts > New payout run, pick the month). The system looks at every partner's wallet balance and builds one line per partner: wallet amount, TDS, amount to transfer, masked bank account and PAN status. Partners below the minimum are skipped and carry over. Partners with no bank account (or no PAN, if you turned that rule on) are marked **On hold**. Nothing moves yet.
2. **Check and approve.** The admin who created the run cannot approve it; a second admin does (can be switched off in Settings for a one-admin team). You can exclude lines. On approval each partner's wallet is reduced by the wallet amount, one partner at a time, safely (a wallet can never go negative and a line is never taken twice).
3. **Pay from your bank.** Download the bank file (CSV: reference, beneficiary, account, IFSC, bank, amount, narration). Upload it in your bank's bulk-payment screen.
4. **Record results.** Upload a CSV with columns `reference, utr` (optionally `status` = paid or failed, and `reason`), or record one line at a time. Failed lines return the money to the partner wallet. When every line is paid or failed, the run closes. Partners get a push notification.

TDS is withheld from the transfer (the partner is paid amount minus TDS). The wallet is reduced by the full amount.

## Settings (Admin > Payouts > Settings, Super Admin)
Minimum payout, payout day (1 to 28, drives the "next payout date" and the due reminder), TDS % with PAN, TDS % without PAN, yearly TDS threshold, hold payouts without PAN, second-approver rule. Every change is saved in the security log.

## Install
Backend:
```
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
Put the result in the server environment as `PAYOUT_ENCRYPTION_KEY` (Render > Environment). Keep a safe copy: if it is lost, saved PANs and bank snapshots cannot be read. Never put it in git or the apps. Without it the page shows a warning and payout runs are switched off.
```
node scripts/apply-phase4-payout-patch.js --dry-run
node scripts/apply-phase4-payout-patch.js
node --test tests/*.test.js
```
The patch adds two lines to `app.js` and extends the security-log action list.

Admin panel (no new packages):
```
node apply-admin-payouts-patch.cjs src --dry-run
node apply-admin-payouts-patch.cjs src
```
Both patch scripts keep `.bak-phase4` copies and support `--revert`.

Optional monthly reminder job: `node scripts/create-monthly-payout-draft.js` (draft for last month; `--period=2026-11` and `--admin=<id>` are optional). It only creates a draft; a person must still approve.

## Partner app
The backend part is ready: `GET /api/partner/payouts` returns the partner's wallet, minimum payout, next payout date and payout history (processing, paid with UTR, returned). The partner app screen is not included: I only have the `app` folder, not `services/Apis`, so I could not match your API helper style safely. Send `services/Apis/partnerBankService.ts` and I will add a payout history screen.

## Before you use it for real
- **TDS:** the defaults (10% with PAN, 20% without, threshold 0) are only starting points. Please confirm the section, rates, threshold and whether you must also collect GST with your CA, and update Settings.
- **PAN entry:** PANs are added by admins (Payouts > a line > Add PAN). A PAN added after a draft exists applies to the next draft, not the current one.
- **Wallet balances:** a payout pays out the partner's whole wallet balance, including balances from before commission existed. If you want to pay only part, tell me.
- **Stored bank details:** the new payout lines keep an encrypted copy of the bank account. The older `BankAccount` records and the existing admin endpoint `/api/partner/bank-account/admin/all` still hold and return account numbers in plain text; I did not change them. I recommend a follow-up to encrypt those too.
- **Do a small test run first**, with one or two partners and a small amount, all the way to a recorded UTR, before the first real month.

## Verification
- Backend: 91 tests, 90 pass; the one failure (`crmPaymentLinks`) fails on your original code too. 14 new tests cover TDS and threshold maths, encryption (including tamper detection), building a run, minimum / hold rules, maker cannot approve, wallets debited exactly once, a wallet that dropped mid-way, UTR validation and duplicates, failed payments refunded, cancel and reverse, bank CSV contents and formula-injection guard, settings validation, payout dates, route roles, and the partner endpoint. Deliberately breaking the self-approval rule, the wallet debit, and the refund each made tests fail.
- Money logic ran against in-memory stand-ins that copy what MongoDB does, not a real database. Transactions (needed for the safe debit) require MongoDB as a replica set, which Atlas is. **I have not run any of this against a real MongoDB**, so the small test run above is important.
- The admin page was rendered in a real browser with sample data; no console errors. It has not run against your real API.
- Not built or compiled: the partner app (nothing was changed there in this phase).

## Reminder
Please revoke and rotate the Gemini API key pasted in chat earlier and the Firebase service-account key.
