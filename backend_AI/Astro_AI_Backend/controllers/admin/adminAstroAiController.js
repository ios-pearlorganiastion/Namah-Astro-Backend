const configService = require('../../services/astroAi/configService');
const horoscope = require('../../services/astroAi/horoscopeService');
const quota = require('../../services/astroAi/quotaService');
const DailyHoroscope = require('../../models/AstroAi/DailyHoroscope');
const { istParts } = require('../../services/astroAi/time');

exports.getConfig = async (req, res) => {
    try {
        res.status(200).json({ success: true, data: await configService.get() });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.updateConfig = async (req, res) => {
    try {
        res.status(200).json({ success: true, data: await configService.update(req.body || {}) });
    } catch (error) {
        res.status(400).json({ success: false, message: error.message });
    }
};

exports.getStats = async (req, res) => {
    try {
        const cfg = await configService.get();
        const { dateKey } = istParts();
        const counts = await quota.readCounts([`global:${dateKey}`, `tokens:in:${dateKey}`, `tokens:out:${dateKey}`]);
        const tokensIn = counts[`tokens:in:${dateKey}`] || 0;
        const tokensOut = counts[`tokens:out:${dateKey}`] || 0;
        const estimatedCost =
            (tokensIn / 1e6) * cfg.inputPricePerMillion + (tokensOut / 1e6) * cfg.outputPricePerMillion;

        res.status(200).json({
            success: true,
            data: {
                dateKey,
                userCallsToday: counts[`global:${dateKey}`] || 0,
                globalDailyCalls: cfg.globalDailyCalls,
                tokensIn,
                tokensOut,
                estimatedCostUsd: Number(estimatedCost.toFixed(4)),
                horoscopesToday: await DailyHoroscope.countDocuments({ dateKey }),
                horoscopesExpected: 24
            }
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.generateHoroscopes = async (req, res) => {
    try {
        const outcome = await horoscope.runDailyJob({ force: req.body?.force === true });
        res.status(200).json({ success: true, data: outcome });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};
