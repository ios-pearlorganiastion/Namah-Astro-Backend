const InboxNotification = require('../models/Notification/InboxNotification');
const User = require('../models/User');
const Partner = require('../models/Partner/Partner');
const Pandit = require('../models/Pandit/Pandit');

const TOKEN_CACHE_TTL_MS = 10 * 60 * 1000;
const TOKEN_CACHE_MAX = 5000;
const BATCH_SIZE = 1000;
const MODELS = { User, Partner, Pandit };
const HIDDEN_DATA_KEYS = new Set(['imageUrl']);

const tokenCache = new Map();

const cacheGet = (token) => {
    const hit = tokenCache.get(token);
    if (!hit) return undefined;
    if (hit.expires < Date.now()) {
        tokenCache.delete(token);
        return undefined;
    }
    return hit.value;
};

const cacheSet = (token, value) => {
    if (tokenCache.size >= TOKEN_CACHE_MAX) {
        tokenCache.delete(tokenCache.keys().next().value);
    }
    tokenCache.set(token, { value, expires: Date.now() + TOKEN_CACHE_TTL_MS });
};

const resolveRecipient = async (token) => {
    const cached = cacheGet(token);
    if (cached !== undefined) return cached;

    let found = null;
    for (const model of ['User', 'Partner', 'Pandit']) {
        const doc = await MODELS[model].findOne({ fcmToken: token }).select('_id').lean();
        if (doc) {
            found = { recipientId: doc._id, recipientModel: model };
            break;
        }
    }
    cacheSet(token, found);
    return found;
};

const cleanData = (data) => {
    const out = {};
    for (const [key, value] of Object.entries(data || {})) {
        if (HIDDEN_DATA_KEYS.has(key) || value === undefined || value === null) continue;
        out[key] = String(value).slice(0, 300);
    }
    return Object.keys(out).length ? out : undefined;
};

const buildDoc = (recipient, { title, body, data }) => {
    const cleaned = cleanData(data);
    return {
        recipientId: recipient.recipientId,
        recipientModel: recipient.recipientModel,
        title: String(title || '').slice(0, 200),
        body: String(body || '').slice(0, 1000),
        type: (data && data.type ? String(data.type) : 'general').slice(0, 40),
        imageUrl: data && data.imageUrl ? String(data.imageUrl) : null,
        data: cleaned
    };
};

const storeForRecipient = async (recipient, payload) => {
    if (!recipient || !payload || !payload.title) return null;
    return InboxNotification.create(buildDoc(recipient, payload));
};

const storeForToken = async (token, payload) => {
    if (!token || !payload || !payload.title) return null;
    const recipient = await resolveRecipient(token);
    if (!recipient) return null;
    return storeForRecipient(recipient, payload);
};

const flush = async (batch) => {
    if (batch.length === 0) return;
    await InboxNotification.insertMany(batch, { ordered: false });
};

const storeBroadcast = async ({ targetType, targetIds, targetModel, title, body, imageUrl }) => {
    const groups = [];
    if (targetType === 'users' || targetType === 'all') groups.push({ model: 'User', filter: { role: 'user' } });
    if (targetType === 'partners' || targetType === 'all') groups.push({ model: 'Partner', filter: {} });
    if (targetType === 'pandits' || targetType === 'all') groups.push({ model: 'Pandit', filter: {} });
    if (targetType === 'specific' && MODELS[targetModel] && Array.isArray(targetIds)) {
        groups.push({ model: targetModel, filter: { _id: { $in: targetIds } } });
    }

    const payload = { title, body, data: { type: 'announcement', ...(imageUrl ? { imageUrl } : {}) } };
    let stored = 0;

    for (const group of groups) {
        let batch = [];
        const cursor = MODELS[group.model].find(group.filter).select('_id').lean().cursor();
        for await (const doc of cursor) {
            batch.push(buildDoc({ recipientId: doc._id, recipientModel: group.model }, payload));
            if (batch.length >= BATCH_SIZE) {
                await flush(batch);
                stored += batch.length;
                batch = [];
            }
        }
        await flush(batch);
        stored += batch.length;
    }
    return stored;
};

module.exports = {
    storeForRecipient,
    storeForToken,
    storeBroadcast,
    resolveRecipient,
    _clearCache: () => tokenCache.clear()
};
