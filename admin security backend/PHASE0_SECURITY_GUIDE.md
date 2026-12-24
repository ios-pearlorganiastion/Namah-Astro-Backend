# Phase 0: Security and Approval Fix

Two zips: `Phase0_Backend.zip` and `Phase0_Admin_Panel.zip`. Both contain only new or changed files. Existing files are patched by a script that checks for an exact match, keeps your line endings, makes a backup, and can be undone with `--revert`.

## What this fixes
1. **Login hole.** Admin, partner, user and pandit login no longer accept a bare mobile number. A verified Firebase token is required. Your apps already send one, so they keep working.
2. **Role escalation.** The partner role can no longer be set from the request, and partner tokens always carry the role `partner`.
3. **Admins are no longer created automatically.** Admins are added by a Super Admin, or by the seed script.
4. **Admin checks hit the database on every request.** A deactivated or deleted admin loses access immediately.
5. **Admin roles:** `super_admin`, `finance`, `support`. Every existing admin counts as Super Admin, so nothing is locked out.
6. **One visibility rule for astrologers** (approved profile, approved KYC, active, complete). It is used in the top list, the detail endpoint, chat/call requests and bookings. The detail endpoint hides wallet, KYC documents and other private fields.
7. **Going on duty requires an approved profile.**
8. **Approvals are recorded:** who approved, when, and a history. Every approval, rejection, activation, KYC review and login goes to an audit log.
9. **Profile edits by approved astrologers go to admin review first.** New page: Profile Changes.
10. **Secrets:** `JWT_SECRET` is required in production. The refresh secret is derived from it instead of a hard-coded string. Admin tokens last 12 hours. Admin login is rate-limited.

## Before you deploy (important)
- `JWT_SECRET` must be set on the server. It is already needed for admin to work today.
- Admins will have to **sign in again once**, because the refresh secret changed.
- The old "Register" tab on the admin login now only works for numbers a Super Admin added first.
- Do not set `DEV_LOGIN_ENABLED` on the live server. It only works outside production anyway.

## Backend steps
1. Unzip `Phase0_Backend.zip` into the backend root.
2. `node scripts/apply-phase0-security-patch.js --dry-run`, then run it again without `--dry-run`. Undo any time with `--revert`.
3. Run the audit (read-only): `node scripts/phase0-audit.js`. It lists:
   - all admin accounts (**remove any you do not recognise**),
   - partners with an unexpected role,
   - unapproved partners who are online,
   - approved partners without approved KYC, who are now hidden from lists.

   `--fix-roles` resets wrong partner roles.
4. If you are locked out, create a Super Admin: `node scripts/create-admin.js +91XXXXXXXXXX "Name" super_admin`.
5. Restart the server.

## Admin panel steps
1. Unzip `Phase0_Admin_Panel.zip` into the admin project root.
2. `node apply-admin-security-patch.cjs --dry-run`, then without `--dry-run`. Undo with `--revert`.
3. Two sidebar items appear: **Profile Changes** (everyone) and **Admin Team** (Super Admin only, with a Security log tab).

## Settings (all optional)
| Variable | Default | Meaning |
|---|---|---|
| `ADMIN_TOKEN_TTL` | `12h` | Admin session length |
| `PARTNER_REQUIRE_KYC` | on | Set `false` to show approved partners even without approved KYC |
| `PROFILE_REREVIEW_ENABLED` | on | Set `false` to let approved partners edit freely again |
| `STRICT_SECURITY` | off | Set `true` to enforce production rules outside production |

## Behaviour changes you will notice
- An astrologer with an approved profile but no approved KYC no longer appears in the **Top** list. The Live list already hid them. The audit script tells you how many.
- An approved astrologer who edits name, photo, bio, experience, specialties or languages sees "sent for admin approval". The old values stay live until an admin approves.
- Chat/call and booking requests to an unapproved astrologer return "currently unavailable".

## What I tested
- 18 new tests pass. They cover login without a token, role forcing, auto-admin removal, admin DB checks, the team rules, visibility, duty, session requests, the profile review and the secret rules.
- All your existing tests still pass, except `crmPaymentLinks`, which was failing before I started.
- I had to update `tests/guru.test.js` so its fake admin works with the new database check.
- Both patch scripts were tested for apply, run-again, and revert (byte-identical).
- The admin pages passed a syntax check only.
- **Not tested:** a real Mongo database, a real Firebase login, and a visual run of the new admin pages. Please try one login and one approval on dev first.

## Still open (Phase 1 onward)
- Rotate the secrets I told you about, and make sure no admin tokens are in screenshots or chats.
- The admin token is still kept in browser storage. Moving it to a secure cookie is a later hardening step.

## Tax suggestion (your question 8)
Ask your CA to confirm, but the common setup is:
- **TDS:** deduct under section 194J (professional fees) on payouts above the yearly threshold, and collect each astrologer's PAN. Payslips then show gross, TDS and net.
- **GST:** commission is your service fee, so it is normally taxable at 18%. Whether the astrologer's own fee is also taxable depends on your model and their turnover.
- I will add configurable TDS % and a PAN field with a minimum-amount rule in the payout phase, and leave the rates for you or your CA to set from the admin panel.
