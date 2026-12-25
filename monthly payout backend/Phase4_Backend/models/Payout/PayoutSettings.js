const mongoose = require('mongoose');

const payoutSettingsSchema = new mongoose.Schema({
    key: { type: String, default: 'main', unique: true },
    minPayoutRupees: { type: Number, default: 500, min: 0 },
    payoutDay: { type: Number, default: 5, min: 1, max: 28 },
    tdsPercent: { type: Number, default: 10, min: 0, max: 100 },
    tdsNoPanPercent: { type: Number, default: 20, min: 0, max: 100 },
    tdsAnnualThresholdRupees: { type: Number, default: 0, min: 0 },
    requirePan: { type: Boolean, default: false },
    requireSecondApprover: { type: Boolean, default: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
}, { timestamps: true });

module.exports = mongoose.model('PayoutSettings', payoutSettingsSchema);
