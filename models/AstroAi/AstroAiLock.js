const mongoose = require('mongoose');

const astroAiLockSchema = new mongoose.Schema({
    name: { type: String, required: true, unique: true },
    lockedUntil: { type: Date, required: true }
});

module.exports = mongoose.model('AstroAiLock', astroAiLockSchema);
