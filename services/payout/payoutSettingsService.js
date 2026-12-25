const PayoutSettings = require('../../models/Payout/PayoutSettings');
const { resolveRange, formatIstDate } = require('../earnings/dateRange');

const DEFAULTS = {
    minPayoutRupees: 500,
    payoutDay: 5,
    tdsPercent: 10,
    tdsNoPanPercent: 20,
    tdsAnnualThresholdRupees: 0,
    requirePan: false,
    requireSecondApprover: true
};

const FIELDS = Object.keys(DEFAULTS);

const getSettings = async () => {
    const stored = await PayoutSettings.findOne({ key: 'main' }).lean();
    const merged = { ...DEFAULTS };
    for (const field of FIELDS) {
        if (stored && stored[field] !== undefined && stored[field] !== null) merged[field] = stored[field];
    }
    return merged;
};

const validate = (input) => {
    const clean = {};
    const number = (name, min, max) => {
        if (input[name] === undefined) return null;
        const value = Number(input[name]);
        if (!Number.isFinite(value) || value < min || value > max) return `${name} must be between ${min} and ${max}.`;
        clean[name] = Math.round(value * 100) / 100;
        return null;
    };
    const flag = (name) => {
        if (input[name] === undefined) return null;
        if (typeof input[name] !== 'boolean') return `${name} must be true or false.`;
        clean[name] = input[name];
        return null;
    };
    const errors = [
        number('minPayoutRupees', 0, 1000000),
        number('payoutDay', 1, 28),
        number('tdsPercent', 0, 100),
        number('tdsNoPanPercent', 0, 100),
        number('tdsAnnualThresholdRupees', 0, 100000000),
        flag('requirePan'),
        flag('requireSecondApprover')
    ].filter(Boolean);
    if (clean.payoutDay !== undefined) clean.payoutDay = Math.round(clean.payoutDay);
    return { clean, error: errors[0] || null };
};

const updateSettings = async (input, adminId) => {
    const { clean, error } = validate(input || {});
    if (error) return { error };
    if (!Object.keys(clean).length) return { error: 'Nothing to update.' };
    const before = await getSettings();
    await PayoutSettings.findOneAndUpdate(
        { key: 'main' },
        { $set: { ...clean, updatedBy: adminId } },
        { upsert: true, new: true }
    );
    return { before, after: await getSettings() };
};

const nextPayoutDate = (settings, now = new Date()) => {
    const today = resolveRange({ preset: 'today' }, now);
    const [year, month, day] = today.fromLabel.split('-').map(Number);
    const pad = (n) => String(n).padStart(2, '0');
    if (day <= settings.payoutDay) return `${year}-${pad(month)}-${pad(settings.payoutDay)}`;
    const nextMonth = month === 12 ? 1 : month + 1;
    const nextYear = month === 12 ? year + 1 : year;
    return `${nextYear}-${pad(nextMonth)}-${pad(settings.payoutDay)}`;
};

const previousPeriod = (now = new Date()) => {
    const lastMonth = resolveRange({ preset: 'last_month' }, now);
    return lastMonth.fromLabel.slice(0, 7);
};

const isRunDue = (settings, now = new Date()) => {
    const today = resolveRange({ preset: 'today' }, now);
    return Number(today.fromLabel.slice(8, 10)) >= settings.payoutDay;
};

module.exports = { DEFAULTS, getSettings, updateSettings, validate, nextPayoutDate, previousPeriod, isRunDue, formatIstDate };
