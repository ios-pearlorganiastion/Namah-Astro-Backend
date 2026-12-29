# Banners that carry real offers (coupons, gifts, product, category, screen, link)

## Apply order
1. **Backend** — copy `be/` over the backend project (new files: `services/couponEngine.js`, `services/bannerOfferService.js`, tests). Restart. No new npm packages.
2. **Admin** — copy `admin/src/...` into the admin project, then from the admin project root run:
   ```
   node apply-admin-coupons-patch.cjs src --dry-run
   node apply-admin-coupons-patch.cjs src
   ```
   It adds the `/coupons` route and a Coupons sidebar entry (backup `.bak-coupons`, `--revert` supported, safe to re-run).
3. **User app** — apply **after** the theme zip (`home_banner_slider.dart` includes the theme changes). Copy `app/lib/...`. `url_launcher` must be in `pubspec.yaml` (add `flutter pub add url_launcher` if missing). Run `flutter analyze`.

## What admins can now do
- **Banners**: each banner has title, subtitle, button text, priority, start and end date, and an *action*:
  Default (opens Astrologers, the old behaviour), Product, Category, Coupon, App screen, or Link.
  Incomplete actions are rejected by the server with a clear message.
- **Coupon banners**: pick a shop coupon or a wallet gift (consultation) coupon from a dropdown. Banners whose coupon is expired, used up or inactive are hidden from users automatically.
- **Coupons page** (new): create and edit shop coupons with percent or fixed amount, minimum order, maximum discount, usage limit, **per-user limit**, **first order only**, **category restriction**, public/hidden, start and end dates.
- Existing coupons keep working unchanged (new fields default to "no restriction").

## What users get
1. Tap a coupon banner → a sheet shows the offer, the criteria and whether they are eligible right now.
2. Shop coupon: **Apply in cart** saves the code; the cart applies it automatically once the cart meets the criteria (kept if only the minimum order is missing).
3. Wallet gift coupon: **Claim** adds it directly and refreshes the wallet.
4. Guests are asked to sign in first.
5. Cart coupon list shows why a coupon cannot be used and disables Apply.
6. The discount is always calculated by the server (one engine for cart, checkout and order), so the amount cannot be tampered with.

## Fixes included
- Admin banner on/off switch called a wrong URL (`/status`); now `/toggle-status` (the server also accepts the old one).
- `priority` was written but not stored; it is now in the schema.
- Cart checkout referenced `Coupon` without importing it (could crash when a coupon was applied); fixed.
- Admin coupon list route was unprotected; it now requires admin.
- Flutter `CouponModel` key names now match the server.

## Test checklist
- Create a shop coupon (10%, minimum 500, first order only). Add a Coupon banner for it. Open it as a new user with a 600 cart: eligible. With a 300 cart: reason shown, code kept, applies once the cart reaches 500.
- Same user after one order: "first order only" blocks it.
- Create a wallet gift coupon, banner for it, tap Claim: wallet increases, second claim is refused.
- Product / Category / Screen / Link banners open the right place. A banner with no action opens Astrologers.
- Set an end date in the past: the banner disappears from the app.

## Honest status
- Backend: 19 of 19 tests pass (in-memory stubs, no real MongoDB).
- Admin pages were rendered in a headless browser with mock data.
- **Flutter code was not compiled** (no SDK here), only bracket-checked. Please run `flutter analyze` and tell me anything it reports.
- Guest detection in the offer sheet reads the server's error text, so it works even if your project has no `isGuest` helper.
