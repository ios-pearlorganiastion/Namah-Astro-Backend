const mongoose = require('mongoose');

const payoutRunSchema = new mongoose.Schema({
    code: { type: String, required: true, unique: true },
    period: { type: String, required: true, index: true },
    status: { type: String, enum: ['draft', 'approving', 'approved', 'completed', 'cancelled'], default: 'draft', index: true },
    isOpen: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    cancelledAt: { type: Date, default: null },
    cancelReason: { type: String, default: null },
    exportCount: { type: Number, default: 0 },
    settingsSnapshot: { type: mongoose.Schema.Types.Mixed, default: null },
    totals: {
        count: { type: Number, default: 0 },
        grossPaise: { type: Number, default: 0 },
        tdsPaise: { type: Number, default: 0 },
        netPaise: { type: Number, default: 0 },
        paidPaise: { type: Number, default: 0 },
        held: { type: Number, default: 0 },
        belowMinimum: { type: Number, default: 0 }
    }
}, { timestamps: true });

payoutRunSchema.index({ isOpen: 1 }, { unique: true, partialFilterExpression: { isOpen: true } });

module.exports = mongoose.model('PayoutRun', payoutRunSchema);
