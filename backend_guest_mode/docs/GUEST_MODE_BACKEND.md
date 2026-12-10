# Guest Mode: Backend Integration

Scope: guest mode only. Nothing for Guru or AI is included. Pooja/pandit logic is untouched.

## How it works
- `POST /api/guest/session { deviceId }` returns a JWT with `role: "guest"` (90 days) and stores a `GuestSession` (TTL-expired by Mongo).
- `verifyToken` now rejects guest tokens with `403 { success:false, code:"GUEST_NOT_ALLOWED" }`. Every existing protected route therefore stays closed to guests with no per-route edits.
- `verifyTokenOrGuest` + `isUserOrGuest` are used only on public browse routes (listed below).

## Files
New: `middleware/rateLimit.js`, `models/Guest/GuestSession.js`, `controllers/Guest/guestController.js`, `routes/GuestRoutes/guestRoutes.js`, `scripts/apply-guest-mode-patch.js`, `tests/guestMode.test.js`
Replaced: `middleware/auth.js` (adds `verifyTokenOrGuest`, `isUserOrGuest`, `GUEST_ROLE`; all other exports behave as before)
Patched by script: `app.js`, `routes/UserRoutes/userAuth.js`, `routes/PatnerRoutes/partnerAuth.js`, `routes/Rituals/RitualsRoutes.js`, `routes/Articles/ArticleRoutes.js`

## Steps
1. Back up the backend (git commit or copy).
2. Copy the new files and replace `middleware/auth.js`, keeping the same folder structure.
3. `node scripts/apply-guest-mode-patch.js --dry-run <backendRoot>` (must say "5 file(s) would change", or "already applied" on re-run).
4. `node scripts/apply-guest-mode-patch.js <backendRoot>`. It is exact-match and atomic: if any file differs from the expected text it aborts and changes nothing. Backups: `*.bak-guest`.
5. Optional `.env`: `GUEST_AI_FREE_MESSAGES=2` (only echoed back in `limits`). `JWT_SECRET` is already used.
6. `npm i` is not needed (jsonwebtoken, mongoose, express already present). Run `node --test tests/guestMode.test.js`.
7. Restart. No data migration. Mongo creates the unique index on `deviceId` and a TTL index on `expiresAt` on first start.

## Routes opened to guests (GET only)
- `/api/user/partners`, `/api/user/all-partners`, `/api/user/search-experts`
- partner `/top-astrologers`, `/astrologerById/:id`
- rituals `/rituals`, `/rituals/search`, `/rituals/detail/:id`
- articles `/list`, `/featured`, `/categories`, `/detail/:slug`, `/related`
Banners, shop catalog, video blogs and agora active sessions were already public. Horoscope and kundli read the user profile, so they stay sign-in only.

## Smoke tests
```
BASE=http://localhost:5000
TOKEN=$(curl -s -X POST $BASE/api/guest/session -H 'Content-Type: application/json' -d '{"deviceId":"d_test12345678"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).token')
curl -s $BASE/api/user/all-partners -H "Authorization: Bearer $TOKEN"      # 200 list
curl -s $BASE/api/user/profile -H "Authorization: Bearer $TOKEN"           # 403 GUEST_NOT_ALLOWED (use any protected user route)
curl -s -X POST $BASE/api/guest/session -H 'Content-Type: application/json' -d '{"deviceId":"x"}'   # 400
```
Regression: log in as a real user and confirm chat, wallet, orders, cart, profile and pooja booking behave as before; partner and pandit login unchanged.

## Rollback
`node scripts/apply-guest-mode-patch.js --revert <backendRoot>`, then restore the old `middleware/auth.js`, and remove the app.js mount if needed (revert handles it).

## Notes
- Rate limit (30 sessions/hour/IP) is in memory per process. Behind a proxy or load balancer set `app.set('trust proxy', 1)` or all clients share one IP; for multiple instances use a shared store.
- A guest token's `id` is the GuestSession id, not a User id. Any future guest-capable route must not look it up in `User`.

## Flutter contract
Request `{ "deviceId": "d_<24 hex>" }` (pattern `^[A-Za-z0-9_-]{8,128}$`). Response `{ success, token, data: { guestId, expiresAt, limits: { aiFreeMessages } } }`. On a 403 with `code: "GUEST_NOT_ALLOWED"` show the sign-in prompt.
