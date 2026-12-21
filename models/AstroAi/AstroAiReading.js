const mongoose = require('mongoose');

const astroAiReadingSchema = new mongoose.Schema(
    {
        cacheKey: { type: String, required: true, unique: true },
        kind: { type: String, enum: ['kundli', 'ask'], required: true },
        lang: { type: String, enum: ['en', 'hi'], required: true },
        text: { type: String, required: true },
        model: { type: String, default: '' },
        tokensIn: { type: Number, default: 0 },
        tokensOut: { type: Number, default: 0 },
        expiresAt: { type: Date, default: null }
    },
    { timestamps: { createdAt: true, updatedAt: false } }
);

astroAiReadingSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('AstroAiReading', astroAiReadingSchema);
