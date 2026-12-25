const mongoose = require('mongoose');

const payoutItemSchema = new mongoose.Schema({
    runId: { type: mongoose.Schema.Types.ObjectId, ref: 'PayoutRun', required: true, index: true },
    partnerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Partner', required: true, index: true },
    reference: { type: String, required: true, unique: true },
    period: { type: String, required: true },
    fy: { type: String, required: true },
    partnerName: { type: String, default: '' },
    partnerKind: { type: String, enum: ['astrologer', 'guru'], default: 'astrologer' },
    status: {
        type: String,
        enum: ['pending', 'excluded', 'held', 'approved', 'paid', 'failed', 'reversed'],
        default: 'pending',
        index: true
    },
    holdReason: { type: String, default: null },
    failureReason: { type: String, default: null },
    grossPaise: { type: Number, required: true, min: 0 },
    tdsPaise: { type: Number, default: 0, min: 0 },
    netPaise: { type: Number, required: true, min: 0 },
    tdsPercent: { type: Number, default: 0 },
    taxablePaise: { type: Number, default: 0 },
    hasPan: { type: Boolean, default: false },
    panMasked: { type: String, default: null },
    periodEarningsPaise: { type: Number, default: 0 },
    bank: {
        holderName: { type: String, default: null },
        bankName: { type: String, default: null },
        accountEncrypted: { type: String, default: null },
        accountMasked: { type: String, default: null },
        ifscCode: { type: String, default: null }
    },
    debitedAt: { type: Date, default: null },
    utr: { type: String, default: null },
    paidAt: { type: Date, default: null },
    paidBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
}, { timestamps: true });

payoutItemSchema.index({ runId: 1, partnerId: 1 }, { unique: true });
payoutItemSchema.index({ partnerId: 1, createdAt: -1 });

module.exports = mongoose.model('PayoutItem', payoutItemSchema);
