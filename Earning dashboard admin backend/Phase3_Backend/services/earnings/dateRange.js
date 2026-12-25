const IST_OFFSET_MS = 5.5 * 3600 * 1000;
const DAY_MS = 86400000;
const MAX_SPAN_DAYS = 731;

const PRESETS = [
    'today', 'yesterday', 'last_7_days', 'last_30_days', 'this_week', 'this_month',
    'last_month', 'this_quarter', 'this_fy', 'last_fy', 'this_year', 'custom'
];

const istParts = (date) => {
    const shifted = new Date(date.getTime() + IST_OFFSET_MS);
    return {
        year: shifted.getUTCFullYear(),
        month: shifted.getUTCMonth(),
        day: shifted.getUTCDate(),
        weekday: shifted.getUTCDay()
    };
};

const istMidnight = (year, month, day) => new Date(Date.UTC(year, month, day) - IST_OFFSET_MS);

const pad = (n) => String(n).padStart(2, '0');

const formatIstDate = (date) => {
    const p = istParts(date);
    return `${p.year}-${pad(p.month + 1)}-${pad(p.day)}`;
};

const parseIstDate = (value) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
    if (!match) return null;
    const [, y, m, d] = match.map(Number);
    const date = istMidnight(y, m - 1, d);
    const back = istParts(date);
    if (back.year !== y || back.month !== m - 1 || back.day !== d) return null;
    return date;
};

const fyStartYear = (parts) => (parts.month >= 3 ? parts.year : parts.year - 1);

const resolveRange = ({ preset = 'last_30_days', from, to } = {}, now = new Date()) => {
    if (!PRESETS.includes(preset)) {
        return { error: 'Unknown date range.' };
    }
    const today = istParts(now);
    const startToday = istMidnight(today.year, today.month, today.day);
    const tomorrow = new Date(startToday.getTime() + DAY_MS);
    let start;
    let end;

    switch (preset) {
        case 'today':
            start = startToday; end = tomorrow; break;
        case 'yesterday':
            start = new Date(startToday.getTime() - DAY_MS); end = startToday; break;
        case 'last_7_days':
            start = new Date(startToday.getTime() - 6 * DAY_MS); end = tomorrow; break;
        case 'last_30_days':
            start = new Date(startToday.getTime() - 29 * DAY_MS); end = tomorrow; break;
        case 'this_week': {
            const sinceMonday = (today.weekday + 6) % 7;
            start = new Date(startToday.getTime() - sinceMonday * DAY_MS); end = tomorrow; break;
        }
        case 'this_month':
            start = istMidnight(today.year, today.month, 1); end = tomorrow; break;
        case 'last_month':
            start = istMidnight(today.year, today.month - 1, 1);
            end = istMidnight(today.year, today.month, 1); break;
        case 'this_quarter':
            start = istMidnight(today.year, Math.floor(today.month / 3) * 3, 1); end = tomorrow; break;
        case 'this_fy':
            start = istMidnight(fyStartYear(today), 3, 1); end = tomorrow; break;
        case 'last_fy':
            start = istMidnight(fyStartYear(today) - 1, 3, 1);
            end = istMidnight(fyStartYear(today), 3, 1); break;
        case 'this_year':
            start = istMidnight(today.year, 0, 1); end = tomorrow; break;
        default: {
            const f = parseIstDate(from);
            const t = parseIstDate(to);
            if (!f || !t) return { error: 'Custom range needs valid from and to dates (YYYY-MM-DD).' };
            if (t < f) return { error: 'The end date is before the start date.' };
            start = f; end = new Date(t.getTime() + DAY_MS);
        }
    }

    const days = Math.round((end.getTime() - start.getTime()) / DAY_MS);
    if (days > MAX_SPAN_DAYS) return { error: `The range can be at most ${MAX_SPAN_DAYS} days.` };

    return {
        preset,
        from: start,
        to: end,
        days,
        fromLabel: formatIstDate(start),
        toLabel: formatIstDate(new Date(end.getTime() - DAY_MS))
    };
};

const previousRange = (range) => {
    const span = range.to.getTime() - range.from.getTime();
    const from = new Date(range.from.getTime() - span);
    const to = range.from;
    return {
        from,
        to,
        days: range.days,
        fromLabel: formatIstDate(from),
        toLabel: formatIstDate(new Date(to.getTime() - DAY_MS))
    };
};

const granularityFor = (days) => {
    if (days <= 62) return 'day';
    if (days <= 190) return 'week';
    return 'month';
};

const bucketKey = (dayKey, granularity) => {
    if (granularity === 'day') return dayKey;
    const date = parseIstDate(dayKey);
    const p = istParts(date);
    if (granularity === 'month') return `${p.year}-${pad(p.month + 1)}`;
    const sinceMonday = (p.weekday + 6) % 7;
    return formatIstDate(new Date(date.getTime() - sinceMonday * DAY_MS));
};

const bucketKeys = (range, granularity) => {
    const keys = [];
    for (let t = range.from.getTime(); t < range.to.getTime(); t += DAY_MS) {
        const key = bucketKey(formatIstDate(new Date(t)), granularity);
        if (keys[keys.length - 1] !== key) keys.push(key);
    }
    return keys;
};

module.exports = {
    PRESETS, resolveRange, previousRange, granularityFor, bucketKey, bucketKeys,
    formatIstDate, parseIstDate, IST_OFFSET_MS, MAX_SPAN_DAYS
};
