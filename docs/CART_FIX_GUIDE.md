# Cart Fix: Backend Changes & Frontend Integration Guide

This guide documents the **Cart API bug fixes** applied in `controllers/User/cartController.js` (backup: `cartController.js.bak-cartfix`) and how the Flutter User App integrates with them.

---

## 1. What Was Fixed in the Backend

| Endpoint | Issue Before | Fix Applied |
| :--- | :--- | :--- |
| `GET /api/user/cart` | Deleted products remained in `cart.items` with `product: null`, causing blank items in the app and blocking checkout with *"One or more products are unavailable"*. | Filters out any item where `!item.product`, recalculates `totalItems` and `totalAmount`, saves the cleaned cart, and returns only valid items. |
| `DELETE /api/user/cart/remove/:productId` | Returned unpopulated `items.product` ObjectIds instead of full product objects, causing remaining items in the app to turn into blank/out-of-stock placeholders. | Calls `await cart.populate("items.product")` after saving, strips any deleted `null` product entries, recalculates totals, and returns the populated cart. |

**No other backend files or APIs were changed.**

---

## 2. Backend Cart API Reference (`/api/user/cart`, Bearer `userToken`)

| Method | Endpoint | Body / Params | Notes |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/user/cart/add` | `{ productId, quantity }` | Returns populated cart |
| `GET` | `/api/user/cart` | - | Returns populated cart; auto-cleans deleted products |
| `PUT` | `/api/user/cart/update` | `{ productId, quantity }` | Returns populated cart |
| `DELETE` | `/api/user/cart/remove/:productId` | URL param `productId` | Now returns populated cart & cleans deleted products |
| `DELETE` | `/api/user/cart/clear` | - | Clears all cart items |
| `POST` | `/api/user/cart/checkout` | - | Existing checkout flow (unchanged) |

---

## 3. Flutter User App Integration Notes

1. **Remove Item (`DELETE /api/user/cart/remove/:productId`):**
   - Remaining items in `response.data.items` now include full `product` objects (`_id`, name, image, price, stock).
   - Keep the defensive guard in `cart_controller.dart` to skip any item missing a populated `product`.
2. **Rapid Quantity Taps (`PUT /api/user/cart/update`):**
   - Debounce quantity updates (~600 ms after the last tap) so only the final quantity is sent.
3. **Out-of-Stock Items:**
   - Ensure the **Remove** button remains visible for out-of-stock items in `cart_screen.dart`.

---

## 4. Verification Checklist
- [ ] Add 2 products to cart → call `DELETE /api/user/cart/remove/<product1>` → verify the remaining item includes full populated `product` details (name, image, price, stock).
- [ ] If a product in a user's cart is deleted from the catalog → call `GET /api/user/cart` → verify the deleted item is removed and `totalItems` / `totalAmount` match the remaining items.
- [ ] Updating quantity and clearing the cart behave identically to before.
