const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const istParts = (date = new Date()) => {
    const shifted = new Date(date.getTime() + IST_OFFSET_MS);
    return {
        dateKey: shifted.toISOString().slice(0, 10),
        monthKey: shifted.toISOString().slice(0, 7),
        hour: shifted.getUTCHours()
    };
};

const nextIstMidnight = (date = new Date()) => {
    const shifted = new Date(date.getTime() + IST_OFFSET_MS);
    const startOfDay = Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate());
    return new Date(startOfDay + DAY_MS - IST_OFFSET_MS);
};

const nextIstMonthStart = (date = new Date()) => {
    const shifted = new Date(date.getTime() + IST_OFFSET_MS);
    const start = Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, 1);
    return new Date(start - IST_OFFSET_MS);
};

const previousDateKey = (dateKey) =>
    new Date(Date.parse(`${dateKey}T00:00:00Z`) - DAY_MS).toISOString().slice(0, 10);

module.exports = { istParts, nextIstMidnight, nextIstMonthStart, previousDateKey, DAY_MS };
