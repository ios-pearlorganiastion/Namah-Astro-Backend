const mongoose = require('mongoose');

const earningLedgerSchema = new mongoose.Schema({
    sourceType: { type: String, enum: ['session', 'booking', 'gift', 'chat_session'], required: true },
    sourceId: { type: mongoose.Schema.Types.ObjectId, required: true },
    partnerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Partner', required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    serviceType: { type: String, enum: ['chat', 'call', 'video', 'live_gift'], required: true },
    partnerKind: { type: String, enum: ['astrologer', 'guru'], default: 'astrologer' },
    grossPaise: { type: Number, required: true, min: 0 },
    commissionPct: { type: Number, required: true, min: 0, max: 100 },
    adminPaise: { type: Number, required: true, min: 0 },
    partnerPaise: { type: Number, required: true, min: 0 },
    legacyPartnerPaise: { type: Number, default: null },
    ruleId: { type: mongoose.Schema.Types.ObjectId, ref: 'CommissionRule', default: null },
    ruleMissing: { type: Boolean, default: false },
    adminCredited: { type: Boolean, default: false },
    couponDiscountPaise: { type: Number, default: 0, min: 0 },
    couponClaimId: { type: mongoose.Schema.Types.ObjectId, default: null },
    mode: { type: String, enum: ['shadow', 'live', 'legacy'], required: true },
    status: { type: String, enum: ['settled', 'reversed'], default: 'settled' },
    settledAt: { type: Date, default: Date.now }
}, { timestamps: { createdAt: true, updatedAt: false } });

earningLedgerSchema.index({ sourceType: 1, sourceId: 1 }, { unique: true });
earningLedgerSchema.index({ settledAt: -1 });
earningLedgerSchema.index({ partnerId: 1, settledAt: -1 });
earningLedgerSchema.index({ serviceType: 1, settledAt: -1 });

module.exports = mongoose.model('EarningLedger', earningLedgerSchema);
