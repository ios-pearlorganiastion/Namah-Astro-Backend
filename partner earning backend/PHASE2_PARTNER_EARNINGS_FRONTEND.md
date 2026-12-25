# Phase 2 Partner Net Earnings: Frontend Integration Guide

This guide explains how to update the **React Native Partner App** (and **Admin Commission Settings**) to display **net partner earnings** alongside gross billed amounts and commission percentages after Phase 2 backend integration.

---

## 1. Backend API Contract (`/api/partner/earnings`)

All endpoints require `Authorization: Bearer <partnerToken>` (`verifyToken, isPartner`).

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/partner/earnings/summary` | Returns `lifetime`, `today`, `thisWeek`, `thisMonth` net totals (live commission subtracted) |
| `GET` | `/api/partner/earnings/analytics` | Returns time-bucketed net earnings graph points |
| `GET` | `/api/partner/earnings/calls` | Returns session/call history with `grossAmount`, `commissionPercent`, `commissionAmount`, `earnedAmount` for live-settled rows |
| `GET` | `/api/partner/earnings/calls/:sessionId` | Returns single session earning detail with the same breakdown fields |

> **Important:** While the Commission Engine is in **`off`** or **`shadow`** mode, no live commission rows exist, so all 4 endpoints return **exact legacy amounts** with no breakdown fields added.

### Example Live-Settled Item Fields
```json
{
  "sessionId": "66a1...",
  "sessionType": "chat",
  "grossAmount": 100,
  "commissionPercent": 20,
  "commissionAmount": 20,
  "earnedAmount": 80
}
```

---

## 2. React Native Partner App — Step by Step

### Step 1: Update Earnings List Card (`/api/partner/earnings/calls`)
- Always show **`earnedAmount`** as the main payout figure (net amount).
- Only when `item.commissionAmount != null && item.commissionAmount > 0` (or `item.commissionPercent != null`), show a subtle subtitle below it:
  ```tsx
  {item.commissionPercent != null && (
    <Text style={styles.subText}>
      after {item.commissionPercent}% commission
    </Text>
  )}
  ```

### Step 2: Update Earnings Detail Screen (`/api/partner/earnings/calls/:sessionId`)
- Display **`earnedAmount`** as the total earned.
- If `detail.grossAmount != null` and `detail.commissionPercent != null`, render a breakdown line:
  ```tsx
  <Text style={styles.breakdown}>
    ₹{detail.grossAmount} billed - ₹{detail.commissionAmount} commission ({detail.commissionPercent}%)
  </Text>
  ```

### Step 3: Summary & Graph Screens (`/summary` & `/analytics`)
- No request changes needed — the backend already subtracts live commission from `lifetime`, `today`, `thisWeek`, `thisMonth`, and every graph bucket automatically.

---

## 3. Admin Panel — Commission Settings (`/partner/commission`)
1. Show current engine mode (`OFF`, `SHADOW`, or `LIVE`) from `GET /api/admin/commission-engine/mode`.
2. Let `finance` and `super_admin` view/edit default rates, overrides (by role or partner), preview calculator, and rule history.
3. Only let `super_admin` switch mode to `LIVE` (with a confirmation step requiring `"GO LIVE"` / `confirm: true`).

---

## 4. Verification Checklist
- [ ] In `shadow` mode, Partner App summary, graph, list, and detail show the exact same amounts as before.
- [ ] After switching to `live` mode and completing a new session, `/api/partner/earnings/summary` and `/analytics` show net earnings.
- [ ] `/api/partner/earnings/calls` and `/calls/:sessionId` return `grossAmount`, `commissionPercent`, `commissionAmount`, and net `earnedAmount`.
- [ ] Partner App displays `"after X% commission"` on list cards and `"₹ billed - ₹ commission (X%)"` on detail view.
- [ ] Old sessions and historical wallet balances remain untouched.
