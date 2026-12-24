const CommissionRule = require('../../models/Commission/CommissionRule');
const CommissionSettings = require('../../models/Commission/CommissionSettings');

const CACHE_MS = 15000;
const cache = { mode: null, modeAt: 0, rules: null, rulesAt: 0 };

const invalidateCache = () => {
    cache.mode = null;
    cache.modeAt = 0;
    cache.rules = null;
    cache.rulesAt = 0;
};

const getEngineMode = async () => {
    const forced = process.env.COMMISSION_ENGINE_MODE;
    if (['off', 'shadow', 'live'].includes(forced)) return forced;
    if (cache.mode && Date.now() - cache.modeAt < CACHE_MS) return cache.mode;
    try {
        const settings = await CommissionSettings.findOne({ key: 'main' }).lean();
        cache.mode = settings?.engineMode || 'shadow';
    } catch (error) {
        cache.mode = cache.mode || 'shadow';
    }
    cache.modeAt = Date.now();
    return cache.mode;
};

const loadActiveRules = async () => {
    if (cache.rules && Date.now() - cache.rulesAt < CACHE_MS) return cache.rules;
    cache.rules = await CommissionRule.find({ active: true }).lean();
    cache.rulesAt = Date.now();
    return cache.rules;
};

const rankOf = (rule) => {
    if (rule.partnerId) return rule.serviceType ? 60 : 50;
    if (rule.partnerKind) return rule.serviceType ? 40 : 30;
    return rule.serviceType ? 20 : 10;
};

const resolveRule = async ({ partnerId, partnerKind, serviceType, at = new Date() }) => {
    const rules = await loadActiveRules();
    let best = null;
    for (const rule of rules) {
        if (rule.effectiveFrom && new Date(rule.effectiveFrom) > at) continue;
        if (rule.partnerId && String(rule.partnerId) !== String(partnerId)) continue;
        if (rule.partnerKind && rule.partnerKind !== partnerKind) continue;
        if (rule.serviceType && rule.serviceType !== serviceType) continue;
        if (!best) {
            best = rule;
            continue;
        }
        const diff = rankOf(rule) - rankOf(best);
        if (diff > 0 || (diff === 0 && new Date(rule.effectiveFrom) > new Date(best.effectiveFrom))) best = rule;
    }
    return best;
};

const toPaise = (rupees) => Math.round(Number(rupees || 0) * 100);

const computeSplit = (grossPaise, percentage) => {
    const pctBasis = Math.round(Number(percentage || 0) * 100);
    const adminPaise = Math.round((grossPaise * pctBasis) / 10000);
    return { adminPaise, partnerPaise: grossPaise - adminPaise };
};

module.exports = {
    getEngineMode,
    resolveRule,
    computeSplit,
    toPaise,
    invalidateCache
};
