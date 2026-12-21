const configService = require('../../services/astroAi/configService');
const horoscope = require('../../services/astroAi/horoscopeService');
const reading = require('../../services/astroAi/readingService');
const quota = require('../../services/astroAi/quotaService');
const safety = require('../../services/astroAi/safety');
const { AstroAiError, messageFor } = require('../../services/astroAi/errors');
const { SIGNS, SUGGESTIONS, SECTIONS } = require('../../services/astroAi/prompts');
const { istParts } = require('../../services/astroAi/time');

const LIMIT_CODES = ['AI_DAILY_LIMIT', 'AI_MONTHLY_LIMIT'];

const langOf = (req) => safety.normalizeLanguage(req.body?.language || req.query?.language || req.query?.lang);

const sendError = async (res, error, lang) => {
    if (!(error instanceof AstroAiError)) {
        console.error('Astro AI error:', error.message);
        return res.status(500).json({ success: false, code: 'SERVER_ERROR', message: messageFor('AI_UNAVAILABLE', lang) });
    }
    const body = { success: false, code: error.code, message: messageFor(error.code, lang) };
    if (LIMIT_CODES.includes(error.code)) body.cta = 'consult_astrologer';
    return res.status(error.status).json(body);
};

const currentQuota = async (userId) => quota.getQuota(userId, await configService.get());

exports.getQuota = async (req, res) => {
    try {
        res.status(200).json({ success: true, data: await currentQuota(req.user.id) });
    } catch (error) {
        sendError(res, error, langOf(req));
    }
};

exports.getSuggestions = (req, res) => {
    const lang = langOf(req);
    res.status(200).json({
        success: true,
        data: {
            sections: Object.keys(SECTIONS),
            questions: SUGGESTIONS.map((s) => ({ text: lang === 'hi' ? s.hi : s.text, needsChart: s.needsChart }))
        }
    });
};

exports.getHoroscope = async (req, res) => {
    const lang = langOf(req);
    try {
        const sign = String(req.params.sign || '').toLowerCase();
        if (!SIGNS.includes(sign)) {
            return res.status(400).json({ success: false, code: 'INVALID_SIGN', message: 'Unknown zodiac sign' });
        }
        const { dateKey } = istParts();
        const data = await horoscope.getLatest(sign, lang, dateKey);
        if (!data || data.stale) horoscope.ensureTodayInBackground();
        if (!data) {
            return res.status(503).json({ success: false, code: 'HOROSCOPE_PENDING', message: messageFor('AI_BUSY', lang) });
        }
        res.status(200).json({ success: true, data });
    } catch (error) {
        sendError(res, error, lang);
    }
};

exports.getAllHoroscopes = async (req, res) => {
    const lang = langOf(req);
    try {
        const { dateKey } = istParts();
        const data = await horoscope.getAllLatest(lang, dateKey);
        if (data.length < SIGNS.length || data.some((row) => row.stale)) horoscope.ensureTodayInBackground();
        res.status(200).json({ success: true, data });
    } catch (error) {
        sendError(res, error, lang);
    }
};

exports.kundliReading = async (req, res) => {
    const lang = langOf(req);
    try {
        const section = String(req.body?.section || 'overview').toLowerCase();
        const result = await reading.kundliReading({ userId: req.user.id, lang, section });
        res.status(200).json({
            success: true,
            data: { ...result, quota: await currentQuota(req.user.id) }
        });
    } catch (error) {
        sendError(res, error, lang);
    }
};

exports.ask = async (req, res) => {
    const lang = langOf(req);
    try {
        const text = safety.sanitizeQuestion(req.body?.text);
        if (!text) throw new AstroAiError('INVALID_MESSAGE', 400);

        if (safety.detectCrisis(text)) {
            return res.status(200).json({
                success: true,
                data: { text: safety.CRISIS_REPLY[lang], source: 'safety', quota: await currentQuota(req.user.id) }
            });
        }
        if (safety.detectInjection(text)) throw new AstroAiError('OFF_TOPIC_BLOCKED', 400);

        const useChart = req.body?.useChart !== false;
        const result = await reading.ask({ userId: req.user.id, text, lang, useChart });
        res.status(200).json({
            success: true,
            data: { ...result, quota: await currentQuota(req.user.id) }
        });
    } catch (error) {
        sendError(res, error, lang);
    }
};
