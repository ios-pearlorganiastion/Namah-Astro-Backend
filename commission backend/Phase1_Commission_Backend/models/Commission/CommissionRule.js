const mongoose = require('mongoose');

const SERVICE_TYPES = ['chat', 'call', 'video', 'live_gift'];
const PARTNER_KINDS = ['astrologer', 'guru'];

const commissionRuleSchema = new mongoose.Schema({
    serviceType: { type: String, enum: SERVICE_TYPES, default: null },
    partnerKind: { type: String, enum: PARTNER_KINDS, default: null },
    partnerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Partner', default: null },
    percentage: { type: Number, required: true, min: 0, max: 100 },
    effectiveFrom: { type: Date, default: Date.now },
    active: { type: Boolean, default: true },
    supersededAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    note: { type: String, default: null, maxlength: 300 }
}, { timestamps: true });

commissionRuleSchema.index({ active: 1, partnerId: 1, serviceType: 1, partnerKind: 1 });

module.exports = mongoose.model('CommissionRule', commissionRuleSchema);
module.exports.SERVICE_TYPES = SERVICE_TYPES;
module.exports.PARTNER_KINDS = PARTNER_KINDS;
