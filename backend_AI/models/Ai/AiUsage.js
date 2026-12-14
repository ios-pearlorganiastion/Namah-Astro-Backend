const mongoose = require('mongoose');

const aiUsageSchema = new mongoose.Schema(
    {
        ownerType: { type: String, enum: ['user', 'guest'], required: true },
        ownerId: { type: mongoose.Schema.Types.ObjectId, required: true },
        freeUsed: { type: Number, default: 0, min: 0 },
        dayKey: { type: String, required: true },
        dayCount: { type: Number, default: 0, min: 0 },
        tokensIn: { type: Number, default: 0 },
        tokensOut: { type: Number, default: 0 },
        consentAt: { type: Date },
        consentVersion: { type: String }
    },
    { timestamps: true }
);

aiUsageSchema.index({ ownerType: 1, ownerId: 1 }, { unique: true });

module.exports = mongoose.model('AiUsage', aiUsageSchema);
