# Phase 1: Commission Engine and Earnings Ledger (backend)

Zip: `Phase1_Commission_Backend.zip`. **Apply Phase 0 first.** This phase uses its admin roles and audit log.

## What it adds
- **Ledger.** Every completed paid service writes one append-only row with the gross amount, commission %, admin share, astrologer share and the rule that was used. A unique index on (source type, source id) means the same session cannot be paid twice, even if a webhook fires twice.
- **Commission rules** (versioned, never edited in place). Most specific wins:
  1. one astrologer and one service
  2. one astrologer, all services
  3. astrologer or guru kind and one service
  4. astrologer or guru kind, all services
  5. one service, everyone
  6. global default

  Services are `chat`, `call`, `video` and `live_gift`. Scheduled bookings use the rate of their mode (Chat, Voice Call or Video Call). Changing a rule only affects **new** sessions. If no rule matches, the engine uses 0%, flags the row and changes nothing, so a missing rule can never silently cut anyone's pay.
- **One settlement function** now sits behind all 7 places that credit an astrologer's wallet: chat/call end, Exotel call webhook (two versions), video call (two paths), booking completion, call end for bookings, and live gifts. Amounts are stored in whole paise to avoid rounding errors.
- **Three modes**, switched from the admin API (Super Admin) or with the `COMMISSION_ENGINE_MODE` server setting:
  - `off`: nothing is recorded, behaviour is exactly as before.
  - `shadow` (default): rows are recorded with the would-be split, but wallets are paid **exactly as before**.
  - `live`: wallets get the net share and the ledger is the source of truth.
- A ledger write failure never blocks a payment outside a transaction (it falls back to the old amount and logs the error).

## Install
1. Unzip into the backend root.
2. `node scripts/apply-phase1-commission-patch.js --dry-run`, then without `--dry-run`. Undo with `--revert`.
3. Restart. The mode starts in **shadow**.
4. Create the default rules. For example, a 20% global default:
   `node scripts/seed-commission-rules.js --global 20`
   To turn your old per-astrologer percentages into rules: `node scripts/seed-commission-rules.js --import-legacy`
5. Back-fill history so dashboards have data (safe to run twice, existing rows are skipped):
   `node scripts/backfill-earning-ledger.js --dry-run`, then without `--dry-run`. Old rows are marked `legacy`, with the split that was actually paid.

## Admin API (needs a Finance or Super Admin token)
Base path `/api/admin/commission-engine`.

| Method and path | Purpose |
|---|---|
| `GET /rules` (`?history=1`) | Active rules, or all rules with history |
| `POST /rules` | Create or replace a rule: `{ percentage, serviceType?, partnerKind?, partnerId?, effectiveFrom?, note? }` |
| `PATCH /rules/:id/deactivate` | Remove a rule |
| `GET /preview?gross=100&serviceType=chat&partnerId=` | What a split would be right now |
| `GET /mode`, `PUT /mode` | Read or set the mode (`PUT` is Super Admin only; `live` needs `confirm: true`) |
| `GET /shadow-report?days=7` | Engine vs actual payout per service, rows with no rule, and completed sessions with no ledger row |
| `GET /ledger` | Recent ledger rows (filter by partner or service) |

The admin screens for all of this are Phase 2. Until then use the scripts and the API.

## Rollout plan
1. Stay in **shadow** for about a week with real rules set.
2. Check `GET /shadow-report`:
   - "earnings without rule" should be 0 once you have a global rule.
   - "completed without ledger" should be 0 or tiny. If not, tell me which service and I will investigate.
   - The difference column shows exactly how much less astrologers will receive.
3. **Do not go live until Phase 2 is deployed**, because the partner app's earnings screens still add up the gross session amounts. Phase 2 makes them show the net share.
4. Go live with `PUT /mode { "engineMode": "live", "confirm": true }`. Rolling back is the same call with `"shadow"`. Ledger rows stay either way.

## Things to know
- The Exotel booking webhook used a fixed 10% before. In shadow it still does. In live it uses your rules, so set a rule for calls first.
- Live gifts were 100% to the astrologer. They will follow the `live_gift` rule once live.
- In live mode, if the same session reaches settlement twice (for example two webhooks), the second one pays 0 instead of crediting again.
- Wallet balances are never changed retroactively.

## What I tested
- 13 new tests: rule priority, rounding, shadow and live behaviour, no double payment, missing-rule safety, a ledger failure not blocking payment, transaction handling, end of a chat session and the call webhook in both modes, and rule and mode validation.
- Breaking the code on purpose made the matching tests fail, so they do check real behaviour.
- All your older tests still pass, except `crmPaymentLinks`, which was failing before I started.
- The patch script applies, re-runs safely and reverts byte for byte.
- **Not tested:** a real MongoDB (real transactions, the real unique index), the video/booking/gift paths end to end (patched and syntax checked only), and the back-fill script against your data. Please run the back-fill with `--dry-run` first and try one chat, one video call and one gift on dev while in shadow mode.
