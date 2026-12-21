const mongoose = require('mongoose');

const astroAiConfigSchema = new mongoose.Schema(
    {
        key: { type: String, default: 'default', unique: true },
        enabled: { type: Boolean, default: true },
        model: { type: String, default: 'gemini-3.5-flash-lite', trim: true },
        thinkingBudget: { type: Number, default: -1, min: -1, max: 24576 },
        temperature: { type: Number, default: 0.6, min: 0, max: 1.5 },
        maxOutputTokens: { type: Number, default: 450, min: 100, max: 1500 },
        horoscopeMaxTokens: { type: Number, default: 900, min: 200, max: 2000 },
        horoscopeJobHourIst: { type: Number, default: 4, min: 0, max: 23 },
        horoscopeCallGapMs: { type: Number, default: 6000, min: 0, max: 60000 },
        kundliPerDay: { type: Number, default: 2, min: 0, max: 50 },
        askPerDay: { type: Number, default: 5, min: 0, max: 100 },
        askPerMonth: { type: Number, default: 30, min: 0, max: 1000 },
        globalDailyCalls: { type: Number, default: 400, min: 1, max: 100000 },
        maxConcurrentCalls: { type: Number, default: 3, min: 1, max: 20 },
        askCacheDays: { type: Number, default: 30, min: 1, max: 365 },
        inputPricePerMillion: { type: Number, default: 0.3, min: 0 },
        outputPricePerMillion: { type: Number, default: 2.5, min: 0 }
    },
    { timestamps: true }
);

module.exports = mongoose.model('AstroAiConfig', astroAiConfigSchema);
