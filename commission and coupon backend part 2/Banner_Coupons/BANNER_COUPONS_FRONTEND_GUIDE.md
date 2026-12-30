# Banner & Coupons Backend — Integration & Frontend Guide

## 1. Overview
This integration connects **Banners** directly to real offers (shop coupons, consultation wallet gifts, products, categories, app screens, or external links) and unifies all shop coupon checks inside one server-side engine (`services/couponEngine.js`).

### What Was Added / Updated
- **New services:** `services/couponEngine.js`, `services/bannerOfferService.js`
- **Updated models:** `models/Banner/Banner.js`, `models/E-comm/Coupon.js`
- **Updated controllers & routes:** Admin/User Banner, Admin/User Coupon, Cart (`cartController.js` merged while keeping the Dec 26 null-product cleanup fix), and Order (`orderController.js`).

---

## 2. Admin Panel Integration

### A. Shop Coupons API (`/api/admin/coupon`) — Requires Admin Token
| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/admin/coupon/add` | Create a new shop coupon |
| `GET` | `/api/admin/coupon/list` | List all coupons (**now strictly enforces `isAdmin`**) |
| `GET` | `/api/admin/coupon/:id` | Get a single coupon |
| `PUT` | `/api/admin/coupon/update/:id` | Update coupon fields |
| `DELETE` | `/api/admin/coupon/delete/:id` | Delete a coupon |

#### Example Create/Update Body (`POST /api/admin/coupon/add`)
```json
{
  "code": "SAVE10",
  "title": "10% Off First Order",
  "description": "Get 10% off up to ₹200 on orders above ₹500",
  "discountType": "PERCENTAGE",
  "discountValue": 10,
  "minimumOrderAmount": 500,
  "maximumDiscount": 200,
  "usageLimit": 100,
  "perUserLimit": 1,
  "firstOrderOnly": true,
  "applicableCategories": [],
  "isPublic": true,
  "isActive": true,
  "startDate": "2026-12-01T00:00:00.000Z",
  "endDate": "2027-03-31T23:59:59.000Z"
}
```
> Existing coupons without the new restriction fields default to "no restriction" and keep working unchanged.

### B. Banners API (`/api/admin/banner`) — Requires Admin Token
| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/admin/banner/coupon-options` | Dropdown list of active shop coupons & wallet gift coupons |
| `POST` | `/api/admin/banner` | Create banner (`multipart/form-data`, image field `image`) |
| `GET` | `/api/admin/banner` | List all banners |
| `GET` | `/api/admin/banner/active` | Active banners (public) |
| `GET` | `/api/admin/banner/:id` | Single banner detail |
| `PUT` | `/api/admin/banner/:id` | Update banner (`multipart/form-data`, optional `image`) |
| `PATCH` | `/api/admin/banner/:id/toggle-status` | Toggle active/inactive |
| `PATCH` | `/api/admin/banner/:id/status` | Alias for `/toggle-status` |
| `DELETE` | `/api/admin/banner/:id` | Delete banner |

Supported redirect/action types:
- Default (none) — opens Astrologers screen (old behavior)
- `product` — opens product detail
- `category` — opens category listing
- `coupon` — opens offer bottom sheet (shop coupon or wallet gift)
- `screen` — opens an app screen
- `link` — opens external URL

---

## 3. User App (Flutter) Integration

### A. User Banners API (`/api/banner`)
| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| `GET` | `/api/banner/user-banners` | Public / Optional | Home banners sorted by `priority`; expired/dead coupon banners are automatically hidden |
| `GET` | `/api/banner/partner-banners` | Public | Partner app banners |
| `GET` | `/api/banner/get-cards` | Public | Home cards |
| `GET` | `/api/banner/:id/offer` | **User Bearer Token** | Returns offer details, criteria, and whether the signed-in user is eligible right now |

**UI flow when user taps a banner:**
1. If it has a `coupon` redirect, call `GET /api/banner/:id/offer`.
2. Show the bottom sheet with title, discount summary, criteria, and eligibility status.
3. For a **shop coupon**: save the code and let the cart apply it automatically via `POST /api/coupon/coupon/apply` or `POST /api/user/cart/checkout`.
4. For a **wallet gift coupon**: claim it via the existing wallet gift endpoint and refresh the wallet balance.
5. Guests receive an auth error → prompt sign-in first.

### B. User Coupons API (`/api/coupon`) — Requires User Bearer Token
| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/coupon/coupons` | List available public coupons with user-level eligibility & reason |
| `POST` | `/api/coupon/coupon/validate` | Validate a coupon code against current cart/user |
| `POST` | `/api/coupon/coupon/apply` | Apply coupon and return server-calculated discount |
| `POST` | `/api/coupon/coupon/remove` | Remove coupon |

### C. Cart & Checkout (`/api/user/cart`) — Requires User Bearer Token
- `GET /api/user/cart` — returns cart (automatically cleans up deleted `null` products and recalculates totals).
- `POST /api/user/cart/checkout` — accepts optional `couponCode`; discount is always calculated server-side by `couponEngine`.

---

## 4. Quick Test Checklist (Postman)
1. Import `banner_coupons_postman_collection.json`.
2. Set variables: `baseUrl`, `adminToken`, `userToken`, `couponId`, `bannerId`, `productId`.
3. Create a shop coupon via **Admin → Add Shop Coupon**.
4. Call **Admin → List Coupons** with an **admin token** (`200 OK`) and verify a normal user token gets `403`.
5. Call **Admin → Coupon Options** to get the dropdown list for banners.
6. Create a Coupon Banner (multipart form with `image` + redirect fields).
7. Call **User → Get User Banners** and **User → Get Banner Offer**.
8. Call **User → Validate Coupon**, **Apply Coupon**, and **Cart Checkout** with `couponCode`.
