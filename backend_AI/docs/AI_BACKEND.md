# AI Astro Assistant: Backend Integration
Requires the Guest Mode update (uses verifyTokenOrGuest, rateLimit). Pooja/pandit untouched.

## Files
New (copy keeping folders): `models/Ai/{AiConfig,AiUsage,AiMessage}.js`, `services/ai/{aiConfigService,aiSafety,aiFaq,aiCache,aiPrompt,aiProvider}.js`, `controllers/Ai/aiController.js`, `controllers/admin/adminAiController.js`, `routes/Ai/aiRoutes.js`, `routes/AdminRoutes/adminAiRoutes.js`, `scripts/apply-ai-patch.js`, `tests/{aiServices,aiController}.test.js`
Patched by script (1 file): `app.js` mounts `/api/ai` and `/api/admin/ai`.

## Steps
1. Back up. Copy the new files.
2. Set env on the server (Render): `ANTHROPIC_API_KEY=<key>` (default provider anthropic, model `claude-haiku-5-5`). To use OpenAI instead set `OPENAI_API_KEY` and change provider/model through the admin config endpoint. `axios` must be in package.json (the original backend already has it).
3. `node scripts/apply-ai-patch.js --dry-run <backendRoot>` ("1 file(s) would change"), then run without `--dry-run`. Backup `app.js.bak-ai`; `--revert` undoes it.
4. `node --test tests/aiServices.test.js tests/aiController.test.js`, restart. Collections `aiconfigs`, `aiusages`, `aimessages` are created on first use; no migration.

## Endpoints (user or guest token)
| Method | Path | Body | Success |
|---|---|---|---|
| GET | /api/ai/quota | - | `data:{freeLimit,freeMessagesLeft,dailyCap,dailyMessagesLeft,consentAccepted,enabled}` |
| POST | /api/ai/consent | - | same shape, consentAccepted true |
| POST | /api/ai/chat | `{text (max 300 chars), language}` | `data:{reply,source:"llm|cache|faq|safety",freeMessagesLeft}` |
| GET | /api/ai/history | - | last 50 messages |
Errors: `AI_CONSENT_REQUIRED` 403, `AI_LIMIT_REACHED` 403, `AI_DAILY_CAP` 429, `AI_DISABLED` 503, `AI_PROVIDER_ERROR` 502, `INVALID_MESSAGE` 400, `RATE_LIMITED` 429 (10 chats/min per user), `INVALID_OWNER` 401.
Admin (admin token): `GET/PUT /api/admin/ai/config`, `GET /api/admin/ai/usage`, `GET /api/admin/ai/flagged`.

## Cost control (in order, per chat)
1. Input cleaned and cut to 300 chars. 2. Crisis phrases get a fixed helpline reply (no LLM, no quota used, flagged). 3. App-help FAQ answers (no LLM, no quota used). 4. Quota reserved atomically (guest 2, user 3 lifetime free messages, daily cap 30; refunded if the provider fails). 5. In-memory answer cache (6 h) for repeated questions. 6. Small cheap model, 350 output tokens, last 6 messages as context, provider call times out at 12 s. All limits, model, prompt addition and the per-million-token prices used for the cost estimate are editable at `PUT /api/admin/ai/config`; the shipped prices are placeholders, set the real ones for your model.
The cache is per server process; with several instances each keeps its own.

## Smoke tests
```
curl -s $BASE/api/ai/quota -H "Authorization: Bearer $TOKEN"
curl -s -X POST $BASE/api/ai/chat -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"text":"hello","language":"en"}'   # 403 AI_CONSENT_REQUIRED
curl -s -X POST $BASE/api/ai/consent -H "Authorization: Bearer $TOKEN"
curl -s -X POST $BASE/api/ai/chat -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"text":"What does Saturn in 10th house mean?","language":"en"}'   # 200 source llm
```
If chat returns 502 `AI_PROVIDER_ERROR`, check the server log line "AI provider error": a code `AI_NOT_CONFIGURED` means the API key env var is missing, otherwise the provider message is printed.

## Rollback
`node scripts/apply-ai-patch.js --revert <backendRoot>`; collections can stay.

## Admin panel (not shared)
Needs an AI settings screen (config), a usage view and a flagged-messages view using the admin endpoints above.

## Notes
Messages are sent to a third-party provider; the app shows a consent notice first (server stores consent per guest/user). Chats are stored in `aimessages` with a TTL and linked to the guest or user id.
