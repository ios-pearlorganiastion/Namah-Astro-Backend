const AstroAiCounter = require('../../models/AstroAi/AstroAiCounter');
const { istParts, nextIstMidnight, nextIstMonthStart, DAY_MS } = require('./time');

const bump = async (key, delta, expiresAt) => {
    const run = () =>
        AstroAiCounter.findOneAndUpdate(
            { key },
            { $inc: { count: delta }, $setOnInsert: { expiresAt } },
            { upsert: true, new: true }
        );
    try {
        return await run();
    } catch (error) {
        if (error && error.code === 11000) return run();
        throw error;
    }
};

const plan = (ownerId, kind, cfg, now) => {
    const { dateKey, monthKey } = istParts(now);
    const dayEnd = new Date(nextIstMidnight(now).getTime() + DAY_MS);
    const monthEnd = new Date(nextIstMonthStart(now).getTime() + DAY_MS);
    const steps = [];

    if (kind === 'ask') {
        steps.push({ key: `ask:d:${ownerId}:${dateKey}`, limit: cfg.askPerDay, expiresAt: dayEnd, code: 'AI_DAILY_LIMIT' });
        steps.push({ key: `ask:m:${ownerId}:${monthKey}`, limit: cfg.askPerMonth, expiresAt: monthEnd, code: 'AI_MONTHLY_LIMIT' });
    } else {
        steps.push({ key: `kundli:d:${ownerId}:${dateKey}`, limit: cfg.kundliPerDay, expiresAt: dayEnd, code: 'AI_DAILY_LIMIT' });
    }
    steps.push({ key: `global:${dateKey}`, limit: cfg.globalDailyCalls, expiresAt: dayEnd, code: 'AI_BUSY' });
    return steps;
};

const reserve = async (ownerId, kind, cfg, now = new Date()) => {
    const taken = [];
    for (const step of plan(ownerId, kind, cfg, now)) {
        let allowed = step.limit > 0;
        if (allowed) {
            const doc = await bump(step.key, 1, step.expiresAt);
            allowed = doc.count <= step.limit;
            if (!allowed) await bump(step.key, -1, step.expiresAt);
            else taken.push(step);
        }
        if (!allowed) {
            await Promise.all(taken.map((t) => bump(t.key, -1, t.expiresAt)));
            return { ok: false, code: step.code };
        }
    }
    return { ok: true, taken };
};

const refund = async (reservation) => {
    if (!reservation || !reservation.taken) return;
    await Promise.all(reservation.taken.map((t) => bump(t.key, -1, t.expiresAt)));
};

const addTokens = async (tokensIn, tokensOut, now = new Date()) => {
    const { dateKey } = istParts(now);
    const expiresAt = new Date(now.getTime() + 40 * DAY_MS);
    await Promise.all([
        bump(`tokens:in:${dateKey}`, tokensIn || 0, expiresAt),
        bump(`tokens:out:${dateKey}`, tokensOut || 0, expiresAt)
    ]);
};

const readCounts = async (keys) => {
    const rows = await AstroAiCounter.find({ key: { $in: keys } }).lean();
    const map = {};
    rows.forEach((row) => { map[row.key] = row.count; });
    return map;
};

const getQuota = async (ownerId, cfg, now = new Date()) => {
    const { dateKey, monthKey } = istParts(now);
    const keys = [
        `ask:d:${ownerId}:${dateKey}`,
        `ask:m:${ownerId}:${monthKey}`,
        `kundli:d:${ownerId}:${dateKey}`
    ];
    const used = await readCounts(keys);
    const left = (limit, key) => Math.max(0, limit - (used[key] || 0));

    return {
        ask: {
            dayLimit: cfg.askPerDay,
            dayLeft: left(cfg.askPerDay, keys[0]),
            monthLimit: cfg.askPerMonth,
            monthLeft: left(cfg.askPerMonth, keys[1]),
            dayResetsAt: nextIstMidnight(now).toISOString(),
            monthResetsAt: nextIstMonthStart(now).toISOString()
        },
        kundli: {
            dayLimit: cfg.kundliPerDay,
            dayLeft: left(cfg.kundliPerDay, keys[2]),
            dayResetsAt: nextIstMidnight(now).toISOString()
        }
    };
};

module.exports = { reserve, refund, addTokens, getQuota, readCounts, bump };
