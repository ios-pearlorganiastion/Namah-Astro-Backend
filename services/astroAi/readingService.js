const crypto = require('crypto');
const Kundli = require('../../models/kundali/Kundali');
const AstroAiReading = require('../../models/AstroAi/AstroAiReading');
const configService = require('./configService');
const gemini = require('./geminiClient');
const quota = require('./quotaService');
const { AstroAiError } = require('./errors');
const { buildChartSummary, chartSignature } = require('./kundliSummary');
const { systemPrompt, kundliPrompt, askPrompt, SECTIONS } = require('./prompts');
const { normalizeForCache } = require('./safety');
const { DAY_MS } = require('./time');

const inflight = new Map();

const sha = (value) => crypto.createHash('sha256').update(value).digest('hex').slice(0, 32);

const mapProviderError = (error) => {
    if (error instanceof AstroAiError) return error;
    console.error('Astro AI provider error:', error.code, error.status, error.message);
    if (error.code === 'AI_RATE_LIMITED' || error.code === 'AI_BUSY') return new AstroAiError('AI_BUSY', 503);
    return new AstroAiError('AI_UNAVAILABLE', 503);
};

const loadSummary = async (userId, { required }) => {
    const kundli = await Kundli.findOne({ userId }).lean();
    if (!kundli) {
        if (required) throw new AstroAiError('KUNDLI_NOT_FOUND', 404);
        return null;
    }
    const summary = buildChartSummary(kundli);
    if (!summary && required) throw new AstroAiError('KUNDLI_INCOMPLETE', 422);
    return summary;
};

const shared = (key, factory) => {
    if (inflight.has(key)) return inflight.get(key);
    const promise = factory().finally(() => inflight.delete(key));
    inflight.set(key, promise);
    return promise;
};

const generateAndStore = async ({ userId, kind, cacheKey, lang, system, prompt, cfg, expiresAt }) => {
    const reservation = await quota.reserve(userId, kind, cfg);
    if (!reservation.ok) throw new AstroAiError(reservation.code, 429);

    let result;
    try {
        result = await gemini.generate({ config: cfg, system, prompt });
    } catch (error) {
        await quota.refund(reservation);
        throw mapProviderError(error);
    }

    await AstroAiReading.updateOne(
        { cacheKey },
        {
            $set: {
                kind, lang, text: result.text, model: cfg.model,
                tokensIn: result.tokensIn, tokensOut: result.tokensOut, expiresAt
            }
        },
        { upsert: true }
    );
    await quota.addTokens(result.tokensIn, result.tokensOut);
    return result.text;
};

const kundliReading = async ({ userId, lang, section }) => {
    const cfg = await configService.get();
    if (!cfg.enabled) throw new AstroAiError('AI_DISABLED', 503);

    const key = SECTIONS[section] ? section : 'overview';
    const summary = await loadSummary(userId, { required: true });
    const cacheKey = `kundli:${lang}:${key}:${chartSignature(summary)}`;

    const cached = await AstroAiReading.findOne({ cacheKey }).lean();
    if (cached) return { text: cached.text, source: 'cache', section: key };

    const text = await shared(cacheKey, () =>
        generateAndStore({
            userId, kind: 'kundli', cacheKey, lang, cfg, expiresAt: null,
            system: systemPrompt(lang),
            prompt: kundliPrompt({ summary, section: key, lang })
        })
    );
    return { text, source: 'llm', section: key };
};

const ask = async ({ userId, text, lang, useChart }) => {
    const cfg = await configService.get();
    if (!cfg.enabled) throw new AstroAiError('AI_DISABLED', 503);

    const summary = useChart ? await loadSummary(userId, { required: false }) : null;
    const signature = summary ? chartSignature(summary) : 'none';
    const cacheKey = `ask:${lang}:${signature}:${sha(normalizeForCache(text))}`;

    const cached = await AstroAiReading.findOne({ cacheKey }).lean();
    if (cached) return { text: cached.text, source: 'cache', usedChart: !!summary };

    const expiresAt = new Date(Date.now() + cfg.askCacheDays * DAY_MS);
    const answer = await shared(cacheKey, () =>
        generateAndStore({
            userId, kind: 'ask', cacheKey, lang, cfg, expiresAt,
            system: systemPrompt(lang),
            prompt: askPrompt({ summary, text, lang })
        })
    );
    return { text: answer, source: 'llm', usedChart: !!summary };
};

module.exports = { kundliReading, ask };
