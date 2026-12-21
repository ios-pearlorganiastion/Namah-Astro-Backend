const AstroAiConfig = require('../../models/AstroAi/AstroAiConfig');

const CACHE_MS = 30 * 1000;
const EDITABLE = [
    'enabled', 'model', 'thinkingBudget', 'temperature', 'maxOutputTokens', 'horoscopeMaxTokens',
    'horoscopeJobHourIst', 'horoscopeCallGapMs', 'kundliPerDay', 'askPerDay', 'askPerMonth',
    'globalDailyCalls', 'maxConcurrentCalls', 'askCacheDays', 'inputPricePerMillion', 'outputPricePerMillion'
];

let cached = null;
let cachedAt = 0;

const get = async () => {
    if (cached && Date.now() - cachedAt < CACHE_MS) return cached;
    let doc = await AstroAiConfig.findOneAndUpdate(
        { key: 'default' },
        { $setOnInsert: { key: 'default' } },
        { upsert: true, new: true, setDefaultsOnInsert: true }
    ).lean();
    if (doc && (doc.model === 'gemini-2.5-flash' || doc.thinkingBudget === 0)) {
        doc = await AstroAiConfig.findOneAndUpdate(
            { key: 'default' },
            { $set: { model: doc.model === 'gemini-2.5-flash' ? 'gemini-3.5-flash-lite' : doc.model, thinkingBudget: -1 } },
            { new: true }
        ).lean() || { ...doc, model: doc.model === 'gemini-2.5-flash' ? 'gemini-3.5-flash-lite' : doc.model, thinkingBudget: -1 };
    }
    cached = doc;
    cachedAt = Date.now();
    return doc;
};

const update = async (patch) => {
    const set = {};
    EDITABLE.forEach((field) => {
        if (patch && patch[field] !== undefined) set[field] = patch[field];
    });
    const doc = await AstroAiConfig.findOneAndUpdate(
        { key: 'default' },
        { $set: set },
        { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
    ).lean();
    cached = doc;
    cachedAt = Date.now();
    return doc;
};

const clearCache = () => {
    cached = null;
    cachedAt = 0;
};

module.exports = { get, update, clearCache, EDITABLE };
