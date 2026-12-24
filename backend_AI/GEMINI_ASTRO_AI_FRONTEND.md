# Gemini Astro AI: Frontend Integration Guide (Flutter & Admin Panel)

This guide explains how to integrate the **Gemini Astro AI** endpoints (`/api/astro-ai/*` and `/api/admin/astro-ai/*`) in the **Flutter User App** and **React Admin Panel**.

---

## 1. Backend API Contract

### User & Guest Endpoints (`/api/astro-ai`)
| Method | Endpoint | Auth | Body / Query | Response |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/astro-ai/horoscope` | `user` or `guest` | `?lang=en\|hi` | All 12 signs (`overall, love, career, health, luckyNumber, luckyColor, date, stale`) |
| `GET` | `/api/astro-ai/horoscope/:sign` | `user` or `guest` | `aries`..`pisces`, `?lang=en\|hi` | Single sign horoscope |
| `GET` | `/api/astro-ai/quota` | `user` only | - | `{ ask: { dayLimit, dayLeft, monthLimit, monthLeft, dayResetsAt, monthResetsAt }, kundli: { dayLimit, dayLeft, dayResetsAt } }` |
| `GET` | `/api/astro-ai/suggestions` | `user` only | `?lang=en\|hi` | Kundli sections + preset questions (`{ text, needsChart }`) |
| `POST` | `/api/astro-ai/kundli-reading` | `user` only (6/min) | `{ language, section }` (`overview\|career\|love\|health\|finance`) | `{ success, data: { text, source, usedChart, quota } }` |
| `POST` | `/api/astro-ai/ask` | `user` only (6/min) | `{ text (max 300), language, useChart (default true) }` | `{ success, data: { text, source, usedChart, quota } }` |

### Admin Endpoints (`/api/admin/astro-ai`, `admin` token)
| Method | Endpoint | Body | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/admin/astro-ai/config` | - | Read model, limits, token pricing, kill switch (`enabled`) |
| `PUT` | `/api/admin/astro-ai/config` | `{ enabled, model, askPerDay, askPerMonth, kundliPerDay, ... }` | Update settings live (no redeploy) |
| `GET` | `/api/admin/astro-ai/stats` | - | Calls today, tokens, estimated cost, horoscopes generated today (of 24) |
| `POST` | `/api/admin/astro-ai/horoscope/generate` | `{ force: true }` | Trigger daily horoscope generation immediately |

---

## 2. Error Codes & Required UI Handling

Every error returns `{ success: false, code, message, cta? }` where `message` is already localized (`en` or `hi`) and safe to display directly.

| Error Code | HTTP Status | What the App Should Show |
| :--- | :--- | :--- |
| `AI_DAILY_LIMIT` / `AI_MONTHLY_LIMIT` | `429` | Show `message` + **"Talk to an Astrologer"** button (`cta: "consult_astrologer"`) |
| `GUEST_NOT_ALLOWED` | `403` | Show the **Sign-In** prompt (when guest taps Quota, Kundli Reading, or Ask-AI) |
| `KUNDLI_NOT_FOUND` | `404` | Prompt user to generate their Kundli first |
| `KUNDLI_INCOMPLETE` | `422` | Prompt user to complete birth date/time/location in Kundli |
| `INVALID_MESSAGE` / `OFF_TOPIC_BLOCKED` | `400` | Show inline validation `message` (max 300 chars, astrology/wellbeing only) |
| `RATE_LIMITED` | `429` | Show "Please wait a moment" (max 6 requests/min) |
| `AI_BUSY` / `AI_UNAVAILABLE` / `AI_DISABLED` | `503` | Show friendly retry / temporarily unavailable message |
| `HOROSCOPE_PENDING` | `503` | Show "Horoscopes updating soon" (only on first deploy before generation) |

---

## 3. Flutter User App — Step by Step

### Step 1: Daily Horoscope Screen (Works for Both Users & Guests)
1. Call `GET /api/astro-ai/horoscope?lang=$lang` (or `/horoscope/$sign?lang=$lang`).
2. Render `overall`, `love`, `career`, `health`, `luckyNumber`, and `luckyColor`.
3. If `stale == true`, show a subtle `"Updating soon"` hint (the backend serves yesterday's horoscope if today's is still generating).

### Step 2: Load Quota & Suggestions on AI Screen Open
1. If user is a **Guest**, show a Sign-In card for Ask-AI & Kundli AI Reading.
2. For signed-in users, call in parallel:
   - `GET /api/astro-ai/quota` → display `"${quota.ask.dayLeft} of ${quota.ask.dayLimit} questions left today"`.
   - `GET /api/astro-ai/suggestions?lang=$lang` → render quick-tap Kundli section chips and preset question chips.
   - **Important:** When a preset question has `needsChart == false`, pass `"useChart": false` in `POST /api/astro-ai/ask` so it hits the shared cache cleanly.

### Step 3: Kundli AI Reading Tabs
1. Show 5 section tabs: `overview`, `career`, `love`, `health`, `finance`.
2. When a tab is tapped, call `POST /api/astro-ai/kundli-reading` with `{ "language": lang, "section": section }`.
3. Update `quota` from `res.data['quota']` (cache hits do not reduce `dayLeft`).
4. Always show a small footer note under every reading: **"Guidance only, not a guarantee."**

### Step 4: Ask-AI Chat Input
1. Enforce a 300-character limit on the input box.
2. Call `POST /api/astro-ai/ask` with `{ "text": text, "language": lang, "useChart": true }`.
3. Update `quota` from `res.data['quota']`.
4. On `429 AI_DAILY_LIMIT` or `AI_MONTHLY_LIMIT`, display the **Talk to an Astrologer** CTA button linking to the Astrologers / Gurus list.

---

## 4. Admin Panel (React) — Step by Step

1. Add an **Astro AI** settings page calling `GET /api/admin/astro-ai/config` and `PUT /api/admin/astro-ai/config` (toggle `enabled`, edit `model`, `askPerDay`, `askPerMonth`, `kundliPerDay`, `globalDailyCalls`, `inputPricePerMillion`, `outputPricePerMillion`).
2. Add a **Stats** card calling `GET /api/admin/astro-ai/stats` to monitor daily calls, tokens, estimated cost, and horoscope generation count (`X / 24`).
3. Add a **"Generate Today's Horoscopes"** button calling `POST /api/admin/astro-ai/horoscope/generate` with `{ "force": true }`.

---

## 5. Verification Checklist
- [ ] Guest and signed-in user both load `GET /api/astro-ai/horoscope?lang=en` and `lang=hi`.
- [ ] Signed-in user sees remaining daily/monthly quota from `GET /api/astro-ai/quota`.
- [ ] `POST /api/astro-ai/kundli-reading` returns cached or generated reading; repeated tap does not reduce `kundli.dayLeft`.
- [ ] `POST /api/astro-ai/ask` returns grounded reply and decrements `ask.dayLeft` only on new generations.
- [ ] Hitting `AI_DAILY_LIMIT` shows the **"Talk to an Astrologer"** button.
- [ ] Admin can update config, view stats, and trigger horoscope generation.
