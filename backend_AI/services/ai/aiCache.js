const MAX_ENTRIES = 500;
const CACHEABLE = new Set(['daily horoscope', 'match my kundli', 'love and career']);

const store = new Map();

const normalize = (text) => String(text || '').toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim();

const cacheKeyFor = (text, language) => {
    const normalized = normalize(text);
    return CACHEABLE.has(normalized) ? `${normalized}|${language}` : null;
};

const getCached = (key) => {
    const entry = store.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
        store.delete(key);
        return null;
    }
    return entry.value;
};

const setCached = (key, value, ttlMs) => {
    if (!key || ttlMs <= 0) return;
    if (store.size >= MAX_ENTRIES) store.delete(store.keys().next().value);
    store.set(key, { value, expiresAt: Date.now() + ttlMs });
};

const clearCache = () => store.clear();

module.exports = { cacheKeyFor, getCached, setCached, clearCache };
