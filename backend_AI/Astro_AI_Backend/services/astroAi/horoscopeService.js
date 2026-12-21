const DailyHoroscope = require('../../models/AstroAi/DailyHoroscope');
const AstroAiCounter = require('../../models/AstroAi/AstroAiCounter');
const configService = require('./configService');
const gemini = require('./geminiClient');
const lock = require('./lockService');
const quota = require('./quotaService');
const { SIGNS, horoscopeSystem, horoscopePrompt } = require('./prompts');
const { istParts, DAY_MS } = require('./time');

const LANGS = ['en', 'hi'];
const KEEP_DAYS = 45;
const MAX_ATTEMPTS_PER_DAY = 6;
const FAILURE_COOLDOWN_MS = 10 * 60 * 1000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const toText = (value) => (value === undefined || value === null ? '' : String(value).trim());

const parseHoroscope = (raw) => {
    const cleaned = String(raw).replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    try {
        const obj = JSON.parse(cleaned);
        const result = {
            overall: toText(obj.overall),
            love: toText(obj.love),
            career: toText(obj.career),
            health: toText(obj.health),
            luckyNumber: toText(obj.luckyNumber),
            luckyColor: toText(obj.luckyColor)
        };
        if (result.overall) return result;
    } catch (error) {
        if (cleaned.length > 20 && !cleaned.startsWith('{')) {
            return { overall: cleaned, love: '', career: '', health: '', luckyNumber: '', luckyColor: '' };
        }
    }
    throw new Error('Unparseable horoscope response');
};

const fetchDayContext = async (getPanchang) => {
    if (!getPanchang) return null;
    try {
        const raw = await getPanchang();
        if (!raw || typeof raw !== 'object') return null;
        const ctx = {};
        ['tithi', 'nakshatra', 'yog', 'karan'].forEach((k) => {
            if (typeof raw[k] === 'string') ctx[k] = raw[k];
        });
        return Object.keys(ctx).length ? ctx : null;
    } catch (error) {
        return null;
    }
};

const generateOne = async ({ sign, lang, dateKey, cfg, dayContext, now = new Date(), sleepFn }) => {
    const result = await gemini.generate({
        config: cfg,
        system: horoscopeSystem(lang),
        prompt: horoscopePrompt({ sign, lang, dateKey, dayContext }),
        maxTokens: cfg.horoscopeMaxTokens,
        json: true,
        sleepFn
    });
    const parsed = parseHoroscope(result.text);
    await DailyHoroscope.updateOne(
        { dateKey, sign, lang },
        {
            $set: {
                ...parsed,
                model: cfg.model,
                generatedAt: now,
                expiresAt: new Date(now.getTime() + KEEP_DAYS * DAY_MS)
            }
        },
        { upsert: true }
    );
    await quota.addTokens(result.tokensIn, result.tokensOut, now);
    return parsed;
};

const isComplete = async (dateKey) =>
    (await DailyHoroscope.countDocuments({ dateKey })) >= SIGNS.length * LANGS.length;

const runDailyJob = async ({ force = false, now = new Date(), getPanchang, sleepFn = sleep } = {}) => {
    const cfg = await configService.get();
    if (!cfg.enabled) return { skipped: 'disabled' };

    const { dateKey } = istParts(now);
    if (!force && (await isComplete(dateKey))) return { skipped: 'complete', dateKey };

    const gotLock = await lock.acquire(`horoscope:${dateKey}`, 30 * 60 * 1000, now);
    if (!gotLock) return { skipped: 'locked', dateKey };

    let generated = 0;
    const failures = [];

    try {
        if (!force) {
            const attempts = await quota.bump(`horoscope:attempts:${dateKey}`, 1, new Date(now.getTime() + 2 * DAY_MS));
            if (attempts.count > MAX_ATTEMPTS_PER_DAY) return { skipped: 'attempt-cap', dateKey };
        }

        const existing = force ? [] : await DailyHoroscope.find({ dateKey }).lean();
        const done = new Set(existing.map((row) => `${row.sign}:${row.lang}`));
        const dayContext = await fetchDayContext(getPanchang);

        for (const sign of SIGNS) {
            for (const lang of LANGS) {
                if (done.has(`${sign}:${lang}`)) continue;
                try {
                    await generateOne({ sign, lang, dateKey, cfg, dayContext, now, sleepFn });
                    generated += 1;
                    if (cfg.horoscopeCallGapMs > 0) await sleepFn(cfg.horoscopeCallGapMs);
                } catch (error) {
                    failures.push({ sign, lang, code: error.code || 'ERROR', message: error.message });
                    if (error.code === 'AI_NOT_CONFIGURED') return { dateKey, generated, failures, aborted: true };
                    if (cfg.horoscopeCallGapMs > 0) await sleepFn(cfg.horoscopeCallGapMs);
                }
            }
        }
        return { dateKey, generated, failures };
    } finally {
        await lock.release(`horoscope:${dateKey}`, failures.length ? FAILURE_COOLDOWN_MS : 0, now);
    }
};

const toPublic = (doc, stale) => ({
    sign: doc.sign,
    lang: doc.lang,
    date: doc.dateKey,
    stale,
    overall: doc.overall,
    love: doc.love,
    career: doc.career,
    health: doc.health,
    luckyNumber: doc.luckyNumber,
    luckyColor: doc.luckyColor
});

const getLatest = async (sign, lang, dateKey) => {
    const today = await DailyHoroscope.findOne({ dateKey, sign, lang }).lean();
    if (today) return toPublic(today, false);
    const rows = await DailyHoroscope.find({ sign, lang }).sort({ dateKey: -1 }).limit(1).lean();
    return rows[0] ? toPublic(rows[0], true) : null;
};

const getAllLatest = async (lang, dateKey) => {
    const rows = await DailyHoroscope.find({ lang }).sort({ dateKey: -1 }).lean();
    const bySign = {};
    rows.forEach((row) => {
        if (!bySign[row.sign]) bySign[row.sign] = row;
    });
    return SIGNS.filter((s) => bySign[s]).map((s) => toPublic(bySign[s], bySign[s].dateKey !== dateKey));
};

let inflight = null;
const ensureTodayInBackground = (options) => {
    if (inflight) return;
    inflight = runDailyJob(options)
        .catch((error) => console.error('Horoscope catch-up failed:', error.message))
        .finally(() => {
            inflight = null;
        });
};

module.exports = {
    runDailyJob, isComplete, getLatest, getAllLatest, ensureTodayInBackground, parseHoroscope, LANGS
};
