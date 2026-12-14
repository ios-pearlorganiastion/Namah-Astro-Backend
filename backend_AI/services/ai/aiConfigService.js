const AiConfig = require('../../models/Ai/AiConfig');

const CACHE_MS = 30 * 1000;

const EDITABLE_FIELDS = [
    'enabled',
    'provider',
    'model',
    'maxOutputTokens',
    'historyMessages',
    'temperature',
    'guestFreeMessages',
    'userFreeMessages',
    'dailyCap',
    'cacheTtlMinutes',
    'inputPricePerMillion',
    'outputPricePerMillion',
    'systemPromptExtra',
    'crisisReply',
    'consentVersion'
];

let cached = null;
let cachedAt = 0;

const getAiConfig = async () => {
    if (cached && Date.now() - cachedAt < CACHE_MS) return cached;

    const config = await AiConfig.findOneAndUpdate(
        { key: 'default' },
        { $setOnInsert: { key: 'default' } },
        { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
    ).lean();

    cached = config;
    cachedAt = Date.now();
    return config;
};

const updateAiConfig = async (patch) => {
    const update = {};
    for (const field of EDITABLE_FIELDS) {
        if (patch[field] !== undefined) update[field] = patch[field];
    }

    const config = await AiConfig.findOneAndUpdate(
        { key: 'default' },
        { $set: update },
        { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true, runValidators: true }
    ).lean();

    cached = config;
    cachedAt = Date.now();
    return config;
};

const clearAiConfigCache = () => {
    cached = null;
    cachedAt = 0;
};

module.exports = { getAiConfig, updateAiConfig, clearAiConfigCache, EDITABLE_FIELDS };
