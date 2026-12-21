const mongoose = require('mongoose');

const astroAiCounterSchema = new mongoose.Schema({
    key: { type: String, required: true, unique: true },
    count: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true }
});

astroAiCounterSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('AstroAiCounter', astroAiCounterSchema);
