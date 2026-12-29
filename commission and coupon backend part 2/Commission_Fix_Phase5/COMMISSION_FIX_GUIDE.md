# Commission fix (Phase 5): partners now receive the net amount, admin receives the commission

## Root cause
1. **The user app ends chats through `POST /api/wallet/end-chat`** (`walletController.endChat`). The earlier commission patch never touched that function, so every chat paid the partner 100% of the amount, whatever rules you set. This is the main reason you saw no deduction.
2. Even on the covered paths, the engine only **recorded** the admin share in the earnings ledger. It was never added to an admin wallet, so nothing showed up in an "admin account".
3. The partner earnings screens subtracted commission only for call and session records, not for wallet chats.
4. The engine pays 100% by design when it is in `shadow` mode, or in `live` mode when no active rule matches. If the Live switch did not save (or `COMMISSION_ENGINE_MODE` is set in the server `.env`), you also get 100%. The doctor script below tells you which case applies.

## What this package changes
| File | Change |
|---|---|
| `controllers/User/walletController.js` | Chat end now settles through the engine. Partner gets the net amount. The chat stores `partnerAmount`, `commissionAmount`, `commissionPercent`. |
| `services/commission/settlementService.js` | In Live mode the admin share is added to the admin user's `walletBalance` (user with `role: 'admin'`, oldest first). Credited once per session, flagged `adminCredited` on the ledger row. |
| `models/Commission/EarningLedger.js` | New source type `chat_session`, new field `adminCredited`. |
| `models/ChatSession/ChatSession.js` | New optional fields for the net and commission amounts. |
| `controllers/exotel/webHookController.js` | Passes `creditAdmin: false` because that path already credits the admin itself (avoids paying the admin twice). |
| `controllers/Patner/partnerEarningsController.js` | Chat earnings (summary, graph, list, detail) use the net amount and return `grossAmount`, `commissionPercent`, `commissionAmount`. |
| `scripts/commission-doctor.js` | New diagnostic. |
| `tests/` | Updated engine tests and 5 new tests. |

Old chats and old wallet balances are not changed. Only sessions that end after the patch is applied are affected.

## Install (backend project root)
```
node scripts/apply-phase5-commission-fix.js --dry-run
node scripts/apply-phase5-commission-fix.js
node --test tests/commissionEngine.test.js tests/commissionPhase5.test.js
```
Copy the `services/`, `models/Commission/`, `scripts/` and `tests/` files from this zip first (they replace the earlier versions). The patch script keeps `.bak-phase5` copies and supports `--revert`. If it prints `FAILED`, your file differs from what it expects: send me that file name.

Restart the backend afterwards.

## Check it works: run the doctor
```
node scripts/commission-doctor.js
```
It reads `MONGODB_URI` from the project `.env` and prints:
1. Which crediting paths are patched. Any `PROBLEM` line is a path still paying 100%. (If the earlier Phase 1 patch was never applied or failed, you will see several. Run `node scripts/apply-phase1-commission-patch.js` first.)
2. The engine mode in effect, and whether it is forced by `COMMISSION_ENGINE_MODE` in the environment. It must say `live`.
3. Active rules, including any that have not started yet.
4. Whether an admin user exists to receive the commission.
5. The latest ledger rows, with commission %, partner and admin amounts, and `ruleMissing`.

## Settings checklist in the admin panel
1. Commission Settings: set a default rate or the per-service, per-role or per-partner rate you want (for example Chat 50%).
2. Mode must be **Live**. In `shadow` the partner still gets 100%.
3. Make sure `COMMISSION_ENGINE_MODE` is not set in the server `.env` (if it is set to `shadow` or `off` it overrides the panel).
4. Rule priority: a rule for one partner and service beats one for one partner, which beats role and service, then role, then service, then "everyone". 

## Test
Book a 2-minute chat at 10/min with a 50% rule: user is charged 20, partner wallet rises by 10, admin wallet rises by 10, the partner earnings screen shows 10 net ("after 50% commission"), and `commission-doctor` shows a row with `mode=live commission=50% adminCredited=true`.

## Honest status
- Tests use in-memory stubs (no real MongoDB or Firebase): 18 of 18 pass.
- Not verified against your live database. Run the doctor first and send me its output if anything still looks wrong.
- The admin's share is credited to the admin user's wallet balance and recorded in the ledger. A separate admin transaction history entry is not created.
- Partner-app wording for chat rows depends on the earlier Phase 2 partner-app patch being installed.
