const crypto = require('crypto');

const MAIN_PLANETS = ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn', 'rahu', 'ketu'];

const pick = (obj, keys) => {
    if (!obj || typeof obj !== 'object') return null;
    for (const key of keys) {
        const value = obj[key];
        if (typeof value === 'string' && value.trim()) return value.trim();
    }
    return null;
};

const parseDashaDate = (value) => {
    if (typeof value !== 'string') return null;
    const [datePart, timePart] = value.trim().split(/\s+/);
    const [day, month, year] = (datePart || '').split('-').map(Number);
    if (!day || !month || !year) return null;
    const [hour, min] = (timePart || '0:0').split(':').map(Number);
    return new Date(year, month - 1, day, hour || 0, min || 0);
};

const currentPeriod = (periods, now = new Date()) => {
    if (!Array.isArray(periods)) return null;
    const found = periods.find((p) => {
        const start = parseDashaDate(p && p.start);
        const end = parseDashaDate(p && p.end);
        return start && end && now >= start && now <= end;
    });
    return found && typeof found.planet === 'string' ? found.planet : null;
};

const asArray = (value) => {
    if (Array.isArray(value)) return value;
    if (value && Array.isArray(value.planets)) return value.planets;
    return [];
};

const buildChartSummary = (kundli, now = new Date()) => {
    const data = (kundli && kundli.data) || {};
    const astro = data.astrological_details || {};

    const planets = asArray(data.planetary_positions)
        .filter((p) => p && typeof p.name === 'string' && MAIN_PLANETS.includes(p.name.toLowerCase()))
        .map((p) => {
            const row = { p: p.name, s: p.sign || null, h: p.house !== undefined ? Number(p.house) : null };
            if (p.isRetro === true || String(p.isRetro).toLowerCase() === 'true') row.r = 1;
            return row;
        });

    const manglikRaw = data.doshas && data.doshas.manglik;
    const manglik = manglikRaw && typeof manglikRaw.manglik_status === 'string' ? manglikRaw.manglik_status : null;

    const summary = {
        lagna: pick(astro, ['ascendant', 'Ascendant', 'lagna']),
        moonSign: pick(astro, ['sign', 'Sign', 'rashi']),
        nakshatra: pick(astro, ['Naksahtra', 'Nakshatra', 'nakshatra']),
        planets,
        dasha: {
            maha: currentPeriod(data.dasha, now),
            antar: currentPeriod(data.antardasha, now),
            pratyantar: currentPeriod(data.pratyantardasha, now)
        },
        manglik
    };

    if (!summary.lagna && planets.length === 0) return null;
    return summary;
};

const chartSignature = (summary) =>
    crypto.createHash('sha256').update(JSON.stringify(summary)).digest('hex').slice(0, 32);

module.exports = { buildChartSummary, chartSignature, currentPeriod };
