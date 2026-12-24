# Phase 0 Admin Security & Partner Review: Frontend Integration Guide

This guide explains how to integrate the **Admin Team (RBAC)**, **Security Audit Log**, and **Partner Profile Changes Review** APIs into the **React Admin Panel** and handle the new partner/duty responses in the **Partner App**.

---

## 1. Backend API Contract

All admin endpoints require `Authorization: Bearer <adminToken>`.

### Admin Team & Audit Log (`/api/admin/team`)
| Method | Endpoint | Role | Body / Notes |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/admin/team/me` | Any active admin | Returns logged-in admin profile + `adminRole` (`super_admin \| finance \| support`) |
| `GET` | `/api/admin/team` | `super_admin` | List all admin accounts |
| `POST` | `/api/admin/team` | `super_admin` | Create admin `{ mobile, name, adminRole }` |
| `PATCH` | `/api/admin/team/:id` | `super_admin` | Update `{ adminRole, isActive }` (protects last super admin & self-changes) |
| `GET` | `/api/admin/team/audit-log` | `super_admin` | View security audit log (`admin_login`, `partner_approval`, `reveal_contact`, etc.) |

### Partner Profile Review & Integrity (`/api/admin/partner-review`)
| Method | Endpoint | Role | Body / Notes |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/admin/partner-review/changes` | Any active admin | List approved partners with staged `pendingChanges` |
| `POST` | `/api/admin/partner-review/changes/:id/decision` | Any active admin | Body `{ decision: "approve" \| "reject", note }` |
| `GET` | `/api/admin/partner-review/integrity` | Any active admin | Read-only counts of unexpected roles, unapproved online partners, or missing KYC |

---

## 2. React Admin Panel — Step by Step

### Step 1: Fetch `adminRole` on Login / App Boot
1. Call `GET /api/admin/team/me` (and read `adminRole` returned by `/api/admin/verify-otp`).
2. Store `adminRole` (`super_admin`, `finance`, or `support`) in your auth context.
3. **Important:** Existing admins default to `super_admin`, and all admins must **sign in again once** after deployment because the refresh secret is now derived from `JWT_SECRET`.

### Step 2: Update Sidebar Visibility
- Show **Profile Changes** (`/partner-review`) to **all** active admins.
- Show **Admin Team** (`/admin-team`, with a **Security Log** tab) **only** when `adminRole === 'super_admin'`.

### Step 3: Build the Admin Team & Security Log Page (`/admin-team`)
1. **Team Tab:**
   - Load rows from `GET /api/admin/team`.
   - **Add Admin modal:** `POST /api/admin/team` with `{ mobile, name, adminRole }`.
   - **Role / Activate toggle:** `PATCH /api/admin/team/:id` with `{ adminRole, isActive }`.
   - Disable self-deactivation/demotion in the UI (the backend also enforces this).
2. **Security Log Tab:**
   - Load rows from `GET /api/admin/team/audit-log` and display `action`, `adminId`, `targetModel`, `targetId`, `meta`, `ip`, and `createdAt`.

### Step 4: Build the Profile Changes Page (`/partner-review`)
1. Load pending edits from `GET /api/admin/partner-review/changes`.
2. Show a side-by-side diff of **Current Live Values** vs. **`pendingChanges`**.
3. Add **Approve** and **Reject** buttons calling `POST /api/admin/partner-review/changes/:id/decision` with `{ decision: "approve" | "reject", note }`.
4. Optionally display a summary banner using `GET /api/admin/partner-review/integrity`.

---

## 3. Partner App — Small UI Updates

1. **Profile Edit (`PUT /api/partner/update-profile`):**
   - If the response includes `pendingReview: true`, display the returned `message` (*"Changes sent for admin approval. They will go live once approved."*) instead of immediately overwriting the live profile card.
2. **Go On Duty (`PATCH /api/partner/duty-on`):**
   - Handle `403` with `code: "PARTNER_NOT_APPROVED"` by showing the returned message (*"Your profile is not approved yet. You can go on duty after admin approval."*).
3. **Login:**
   - Ensure admin, partner, user, and pandit logins continue sending a verified Firebase ID token (bare mobile-only login is disabled in production).

---

## 4. Verification Checklist
- [ ] All admins sign in again once after deploy and see `adminRole` from `GET /api/admin/team/me`.
- [ ] Only `super_admin` sees and accesses **Admin Team** and **Security Log**.
- [ ] Deactivating an admin immediately blocks their existing token (`403`).
- [ ] Approved partner editing name/photo/bio returns `pendingReview: true` and appears under **Profile Changes**.
- [ ] Admin approving applies `pendingChanges` live; rejecting leaves the old values live.
- [ ] Unapproved partner tapping Go On Duty receives `403 PARTNER_NOT_APPROVED`.
