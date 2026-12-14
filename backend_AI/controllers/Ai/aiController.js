const mongoose = require('mongoose');
const AiUsage = require('../../models/Ai/AiUsage');
const AiMessage = require('../../models/Ai/AiMessage');
const { getAiConfig } = require('../../services/ai/aiConfigService');
const { sanitizeUserText, detectCrisis, normalizeLanguage } = require('../../services/ai/aiSafety');
const { matchFaq } = require('../../services/ai/aiFaq');
const { cacheKeyFor, getCached, setCached } = require('../../services/ai/aiCache');
const { buildSystemPrompt, buildMessages } = require('../../services/ai/aiPrompt');
const { generateReply } = require('../../services/ai/aiProvider');

const HISTORY_PAGE_SIZE = 50;

const fail = (res, status, code, message, extra = {}) =>
    res.status(status).json({ success: false, code, message, ...extra });

const resolveOwner = (req) => {
    if (!req.user || !mongoose.isValidObjectId(req.user.id)) return null;
    return {
        type: req.user.role === 'guest' ? 'guest' : 'user',
        id: new mongoose.Types.ObjectId(req.user.id)
    };
};

const dayKey = () => new Date().toISOString().slice(0, 10);

const freeLimitFor = (owner, config) =>
    owner.type === 'guest' ? config.guestFreeMessages : config.userFreeMessages;

const ensureUsage = async (owner) => {
    const today = dayKey();
    const filter = { ownerType: owner.type, ownerId: owner.id };
    let usage;

    try {
        usage = await AiUsage.findOneAndUpdate(
            filter,
            { $setOnInsert: { ...filter, dayKey: today } },
            { upsert: true, returnDocument: 'after' }
        );
    } catch (error) {
        if (error.code !== 11000) throw error;
        usage = await AiUsage.findOne(filter);
    }

    if (usage.dayKey !== today) {
        usage = await AiUsage.findOneAndUpdate(
            { _id: usage._id },
            { $set: { dayKey: today, dayCount: 0 } },
            { returnDocument: 'after' }
        );
    }

    return usage;
};

const reserveQuota = async (usage, limit, dailyCap) => {
    const updated = await AiUsage.findOneAndUpdate(
        { _id: usage._id, freeUsed: { $lt: limit }, dayCount: { $lt: dailyCap } },
        { $inc: { freeUsed: 1, dayCount: 1 } },
        { returnDocument: 'after' }
    );
    if (updated) return { ok: true, usage: updated };

    const fresh = await AiUsage.findById(usage._id);
    return { ok: false, code: fresh.freeUsed >= limit ? 'AI_LIMIT_REACHED' : 'AI_DAILY_CAP' };
};

const releaseQuota = (usageId) =>
    AiUsage.updateOne(
        { _id: usageId, freeUsed: { $gt: 0 }, dayCount: { $gt: 0 } },
        { $inc: { freeUsed: -1, dayCount: -1 } }
    );

const estimateCost = (config, tokensIn, tokensOut) =>
    (tokensIn * config.inputPricePerMillion + tokensOut * config.outputPricePerMillion) / 1e6;

const saveExchange = (owner, userText, reply, meta) =>
    AiMessage.insertMany([
        {
            ownerType: owner.type,
            ownerId: owner.id,
            role: 'user',
            content: userText,
            source: meta.source,
            flagged: meta.flagged || false,
            flagReason: meta.flagReason
        },
        {
            ownerType: owner.type,
            ownerId: owner.id,
            role: 'assistant',
            content: reply,
            source: meta.source,
            model: meta.model,
            tokensIn: meta.tokensIn || 0,
            tokensOut: meta.tokensOut || 0,
            costUsd: meta.costUsd || 0
        }
    ]);

const loadHistory = async (owner, count) => {
    if (count <= 0) return [];
    const rows = await AiMessage.find({
        ownerType: owner.type,
        ownerId: owner.id,
        source: { $in: ['llm', 'cache'] }
    })
        .sort({ createdAt: -1 })
        .limit(count)
        .select('role content')
        .lean();
    return rows.reverse();
};

const quotaPayload = (usage, config, owner) => {
    const limit = freeLimitFor(owner, config);
    return {
        freeLimit: limit,
        freeMessagesLeft: Math.max(0, limit - usage.freeUsed),
        dailyCap: config.dailyCap,
        dailyMessagesLeft: Math.max(0, config.dailyCap - usage.dayCount),
        consentAccepted: Boolean(usage.consentAt) && usage.consentVersion === config.consentVersion,
        enabled: config.enabled
    };
};

const getQuota = async (req, res) => {
    try {
        const owner = resolveOwner(req);
        if (!owner) return fail(res, 401, 'INVALID_OWNER', 'Invalid session.');
        const config = await getAiConfig();
        const usage = await ensureUsage(owner);
        return res.status(200).json({ success: true, data: quotaPayload(usage, config, owner) });
    } catch (error) {
        return fail(res, 500, 'SERVER_ERROR', error.message);
    }
};

const recordConsent = async (req, res) => {
    try {
        const owner = resolveOwner(req);
        if (!owner) return fail(res, 401, 'INVALID_OWNER', 'Invalid session.');
        const config = await getAiConfig();
        const usage = await ensureUsage(owner);
        const updated = await AiUsage.findOneAndUpdate(
            { _id: usage._id },
            { $set: { consentAt: new Date(), consentVersion: config.consentVersion } },
            { returnDocument: 'after' }
        );
        return res.status(200).json({ success: true, data: quotaPayload(updated, config, owner) });
    } catch (error) {
        return fail(res, 500, 'SERVER_ERROR', error.message);
    }
};

const chat = async (req, res) => {
    try {
        const config = await getAiConfig();
        if (!config.enabled) {
            return fail(res, 503, 'AI_DISABLED', 'The assistant is temporarily unavailable.');
        }

        const owner = resolveOwner(req);
        if (!owner) return fail(res, 401, 'INVALID_OWNER', 'Invalid session.');

        const text = sanitizeUserText(req.body.text);
        if (!text) return fail(res, 400, 'INVALID_MESSAGE', 'A message is required.');

        const language = normalizeLanguage(req.body.language);
        const limit = freeLimitFor(owner, config);
        const usage = await ensureUsage(owner);
        const quota = quotaPayload(usage, config, owner);

        if (!quota.consentAccepted) {
            return fail(res, 403, 'AI_CONSENT_REQUIRED', 'Please accept the AI notice to continue.');
        }

        if (detectCrisis(text)) {
            await saveExchange(owner, text, config.crisisReply, {
                source: 'safety',
                flagged: true,
                flagReason: 'crisis'
            });
            return res.status(200).json({
                success: true,
                data: { reply: config.crisisReply, source: 'safety', freeMessagesLeft: quota.freeMessagesLeft }
            });
        }

        const faqReply = matchFaq(text, language);
        if (faqReply) {
            await saveExchange(owner, text, faqReply, { source: 'faq' });
            return res.status(200).json({
                success: true,
                data: { reply: faqReply, source: 'faq', freeMessagesLeft: quota.freeMessagesLeft }
            });
        }

        const reservation = await reserveQuota(usage, limit, config.dailyCap);
        if (!reservation.ok) {
            const message =
                reservation.code === 'AI_LIMIT_REACHED'
                    ? 'Your free messages have ended.'
                    : 'Daily message limit reached. Please try again tomorrow.';
            return fail(res, reservation.code === 'AI_LIMIT_REACHED' ? 403 : 429, reservation.code, message, {
                freeMessagesLeft: quota.freeMessagesLeft
            });
        }

        const freeMessagesLeft = Math.max(0, limit - reservation.usage.freeUsed);
        const cacheKey = cacheKeyFor(text, language);
        const cachedReply = cacheKey ? getCached(cacheKey) : null;

        if (cachedReply) {
            await saveExchange(owner, text, cachedReply, { source: 'cache' });
            return res.status(200).json({
                success: true,
                data: { reply: cachedReply, source: 'cache', freeMessagesLeft }
            });
        }

        let result;
        try {
            const history = await loadHistory(owner, config.historyMessages);
            result = await generateReply({
                provider: config.provider,
                model: config.model,
                system: buildSystemPrompt(config, language),
                messages: buildMessages(history, text),
                maxTokens: config.maxOutputTokens,
                temperature: config.temperature
            });
        } catch (error) {
            await releaseQuota(usage._id);
            console.error('AI provider error:', error.code, error.message);
            return fail(res, 502, 'AI_PROVIDER_ERROR', 'Could not get a reply. Please try again.');
        }

        if (cacheKey) setCached(cacheKey, result.text, config.cacheTtlMinutes * 60 * 1000);

        await Promise.all([
            saveExchange(owner, text, result.text, {
                source: 'llm',
                model: config.model,
                tokensIn: result.tokensIn,
                tokensOut: result.tokensOut,
                costUsd: estimateCost(config, result.tokensIn, result.tokensOut)
            }),
            AiUsage.updateOne(
                { _id: usage._id },
                { $inc: { tokensIn: result.tokensIn, tokensOut: result.tokensOut } }
            )
        ]);

        return res.status(200).json({
            success: true,
            data: { reply: result.text, source: 'llm', freeMessagesLeft }
        });
    } catch (error) {
        return fail(res, 500, 'SERVER_ERROR', error.message);
    }
};

const getHistory = async (req, res) => {
    try {
        const owner = resolveOwner(req);
        if (!owner) return fail(res, 401, 'INVALID_OWNER', 'Invalid session.');
        const rows = await AiMessage.find({ ownerType: owner.type, ownerId: owner.id })
            .sort({ createdAt: -1 })
            .limit(HISTORY_PAGE_SIZE)
            .select('role content createdAt')
            .lean();
        return res.status(200).json({ success: true, data: rows.reverse() });
    } catch (error) {
        return fail(res, 500, 'SERVER_ERROR', error.message);
    }
};

module.exports = { getQuota, recordConsent, chat, getHistory, resolveOwner, quotaPayload };
