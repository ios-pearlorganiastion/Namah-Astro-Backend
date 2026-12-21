const configService = require('./configService');
const horoscope = require('./horoscopeService');
const { istParts } = require('./time');

const TICK_MS = 60 * 1000;
let timer = null;

const getPanchang = async () => {
    try {
        const { getAstrologyData } = require('../../utils/astrologyService');
        const now = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
        return await getAstrologyData('basic_panchang', {
            day: now.getUTCDate(),
            month: now.getUTCMonth() + 1,
            year: now.getUTCFullYear(),
            hour: 6,
            min: 0,
            lat: 28.6139,
            lon: 77.209,
            tzone: 5.5
        });
    } catch (error) {
        return null;
    }
};

const tick = async () => {
    try {
        const cfg = await configService.get();
        if (!cfg.enabled) return;
        const { dateKey, hour } = istParts();
        if (hour < cfg.horoscopeJobHourIst) return;
        if (await horoscope.isComplete(dateKey)) return;
        const outcome = await horoscope.runDailyJob({ getPanchang });
        if (outcome && outcome.generated) {
            console.log(`Horoscope job ${dateKey}: generated ${outcome.generated}, failed ${outcome.failures.length}`);
        }
    } catch (error) {
        console.error('Horoscope job error:', error.message);
    }
};

const start = () => {
    if (timer || process.env.ASTRO_AI_JOB === 'off') return timer;
    timer = setInterval(tick, TICK_MS);
    if (timer.unref) timer.unref();
    const first = setTimeout(tick, 30 * 1000);
    if (first.unref) first.unref();
    return timer;
};

module.exports = { start, tick };
