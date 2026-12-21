const mongoose = require('mongoose');

const dailyHoroscopeSchema = new mongoose.Schema(
    {
        dateKey: { type: String, required: true },
        sign: { type: String, required: true },
        lang: { type: String, enum: ['en', 'hi'], required: true },
        overall: { type: String, default: '' },
        love: { type: String, default: '' },
        career: { type: String, default: '' },
        health: { type: String, default: '' },
        luckyNumber: { type: String, default: '' },
        luckyColor: { type: String, default: '' },
        model: { type: String, default: '' },
        generatedAt: { type: Date, default: Date.now },
        expiresAt: { type: Date, required: true }
    },
    { timestamps: false }
);

dailyHoroscopeSchema.index({ dateKey: 1, sign: 1, lang: 1 }, { unique: true });
dailyHoroscopeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('DailyHoroscope', dailyHoroscopeSchema);
