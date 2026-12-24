const mongoose = require('mongoose');

const commissionSettingsSchema = new mongoose.Schema({
    key: { type: String, default: 'main', unique: true },
    engineMode: { type: String, enum: ['off', 'shadow', 'live'], default: 'shadow' },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
}, { timestamps: true });

module.exports = mongoose.model('CommissionSettings', commissionSettingsSchema);
