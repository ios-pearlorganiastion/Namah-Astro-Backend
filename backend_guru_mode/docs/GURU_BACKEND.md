# Spiritual Guru: Backend Integration

A guru is a `Partner` document with `kind: "guru"`. Chat, call, video, billing, KYC, approval and payouts reuse the astrologer engine. Pooja/pandit logic is untouched.
Requires the Guest Mode update first (the guru list uses `verifyTokenOrGuest`).

## Files
New: `controllers/User/guruController.js`, `controllers/admin/adminGuruController.js`, `routes/UserRoutes/guruRoutes.js`, `routes/AdminRoutes/adminGuruRoutes.js`, `scripts/apply-guru-patch.js`, `tests/guru.test.js`
Patched by script (4 files): `app.js` (2 mounts), `models/Partner/Partner.js` (`kind` enum astrologer|guru, default astrologer), `controllers/User/userAuth.js` (astrologer lists add `kind: {$ne:'guru'}`), `controllers/Patner/partnerAuth.js` (top astrologers excludes gurus; `register` accepts `kind`)

## Steps
1. Back up. Copy the 6 new files keeping folders.
2. `node scripts/apply-guru-patch.js --dry-run <backendRoot>` should say "4 file(s) would change".
3. `node scripts/apply-guru-patch.js <backendRoot>` (exact-match, atomic, backups `*.bak-guru`; aborts untouched if a file differs).
4. `node --test tests/guru.test.js`, then restart. No migration: partners without `kind` behave as astrologers because the filter is `$ne:'guru'`.

## Endpoints
| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | /api/user/gurus | user or guest | query `search`, `specialty`; approved, verified, active gurus only; max 100 |
| GET | /api/user/gurus/:id | user or guest | 400 invalid id, 404 not visible |
| GET | /api/admin/gurus | admin | `page`, `limit`, `status=Pending|Approved|Rejected` |
| PATCH | /api/admin/gurus/:id/kind | admin | body `{kind:"guru"|"astrologer"}` |

Guru item: `_id, fullName, profilePic, city, specialties, languages, experience, qualification, minRate, bio, averageRating, totalReviews, firebaseUid, allowChat, allowAudioCalls, allowVideoCalls, title:"Spiritual Guru", isVerified:true, status:"ONLINE|BUSY|OFFLINE"`.

## Smoke tests
```
TOKEN=<guest or user token>
curl -s $BASE/api/user/gurus -H "Authorization: Bearer $TOKEN"        # 200 {success,count,data}
curl -s $BASE/api/user/gurus/<id> -H "Authorization: Bearer $TOKEN"   # 200 or 404
curl -s -X PATCH $BASE/api/admin/gurus/<partnerId>/kind -H "Authorization: Bearer $ADMIN" -H 'Content-Type: application/json' -d '{"kind":"guru"}'
curl -s $BASE/api/user/all-partners -H "Authorization: Bearer $TOKEN"  # gurus must NOT appear
```
If `/api/user/gurus` returns 403 or 404 while the others work, check that the `/api/user` router in `app.js` is not mounted with a blanket `verifyToken` before the guru mount; move the guru mount line above it.

## Becoming a guru
- New: in the partner app, choose Astrologer, then GURU on the register-mobile screen; registration sends `kind=guru`. The usual KYC and admin approval apply, then the guru shows in the user app Experts, Gurus tab.
- Existing partner: `PATCH /api/admin/gurus/:id/kind`.

## Rollback
`node scripts/apply-guru-patch.js --revert <backendRoot>`. Data is untouched; `kind` stays on documents and is ignored.

## Regression checklist
Astrologer lists and search unchanged and show no gurus; astrologer registration without `kind` still works; chat/call with a guru works like an astrologer; pandit and pooja flows unchanged.

## Admin panel (not shared, must be added by that developer)
Guru list and approval filter via `/api/admin/gurus`, a kind toggle, and guru signups appear in the normal partner approval queue.
