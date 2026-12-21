const AstroAiLock = require('../../models/AstroAi/AstroAiLock');

const acquire = async (name, holdMs, now = new Date()) => {
    const lockedUntil = new Date(now.getTime() + holdMs);
    try {
        const res = await AstroAiLock.updateOne(
            { name, lockedUntil: { $lte: now } },
            { $set: { lockedUntil } },
            { upsert: true }
        );
        return !!res;
    } catch (error) {
        if (error && error.code === 11000) return false;
        throw error;
    }
};

const release = async (name, keepMs = 0, now = new Date()) => {
    await AstroAiLock.updateOne({ name }, { $set: { lockedUntil: new Date(now.getTime() + keepMs) } });
};

module.exports = { acquire, release };
